#!/usr/bin/env node
// -----------------------------------------------------------------------------
// MetricVault regression smoke test
// -----------------------------------------------------------------------------
// Fires every premium-AI tool and every real-data tool against the production
// (or staging) deployment and verifies a MINIMUM payload is returned. Catches
// the "silently broken tool" class of bug (e.g., ReferenceError in a scope
// that still returns 200) that the earlier scope-fix spree uncovered.
//
// Usage:
//   BASE_URL=https://metricvaultai.com node tests/smoke.mjs
//   BASE_URL=https://metricvaultai.com node tests/smoke.mjs --tools=audience_overlap,tech_stack
//   BASE_URL=https://metricvaultai.com node tests/smoke.mjs --concurrency=8 --timeout-ms=90000
//
// Exit codes:
//   0  all tools passed minimum-field coverage
//   1  one or more tools failed
//   2  config / network problem before a test ran
// -----------------------------------------------------------------------------

import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';

const BASE_URL = process.env.BASE_URL || 'https://metricvaultai.com';
const args = Object.fromEntries(process.argv.slice(2).map(a => {
    const m = a.match(/^--([^=]+)(?:=(.*))?$/);
    return m ? [m[1], m[2] ?? true] : [a, true];
}));
const CONCURRENCY = Number(args.concurrency || 4);
const TIMEOUT_MS = Number(args['timeout-ms'] || 120000);
const ONLY = args.tools ? String(args.tools).split(',').map(s => s.trim()) : null;

// -----------------------------------------------------------------------------
// Test cases — one entry per tool with the minimum fields we expect back
// -----------------------------------------------------------------------------
// Each case: { kind, tool, query, requiredFields, minArrayLen?, endpoint }
// - kind 'premium-ai' → /api/premium-ai with {type, query}
// - kind 'tool'       → /api/tools with {type, url}
// - requiredFields    → must exist in response (dotted paths supported)
// - minArrayLen       → {fieldPath: count} requires array length ≥ count

const CASES = [
    // -------- core SEO (premium-ai) --------
    { kind: 'ai', tool: 'domain_overview',     query: 'adidas.com',          required: ['domain', 'authorityScore', 'topKeywords'], minLen: { topKeywords: 3 } },
    { kind: 'ai', tool: 'keyword_overview',    query: 'running shoes',       required: ['keyword', 'volume', 'difficulty', 'intent'] },
    { kind: 'ai', tool: 'keyword_magic',       query: 'running shoes',       required: ['keywords'], minLen: { keywords: 5 } },
    { kind: 'ai', tool: 'keyword_gap',         query: 'nike.com vs adidas.com', required: ['missingKeywords'] },
    { kind: 'ai', tool: 'site_audit',          query: 'adidas.com',          required: ['healthScore'] },
    { kind: 'ai', tool: 'traffic_intel',       query: 'adidas.com',          required: ['monthlyVisits'] },
    { kind: 'ai', tool: 'backlink_profile',    query: 'adidas.com',          required: ['totalBacklinks', 'referringDomains'] },
    { kind: 'ai', tool: 'ai_visibility',       query: 'Nike',                required: ['visibilityScore', 'platforms'], minLen: { platforms: 3 } },
    { kind: 'ai', tool: 'brand_monitor',       query: 'Nike',                required: [] },
    { kind: 'ai', tool: 'competitor_battle',   query: 'nike vs adidas',      required: [] },
    { kind: 'ai', tool: 'audience_overlap',    query: 'nike.com vs adidas.com', required: ['demographics'], minLen: { 'demographics.age': 4, 'demographics.income': 3, 'demographics.education': 3 } },
    { kind: 'ai', tool: 'content_optimizer',   query: 'https://example.com/seo-guide | seo tools', required: [] },
    { kind: 'ai', tool: 'content_repurpose',   query: 'How to optimize page speed', required: [] },
    { kind: 'ai', tool: 'seo_brief',           query: 'content marketing',   required: [] },
    { kind: 'ai', tool: 'topic_research',      query: 'running shoes',       required: [] },
    { kind: 'ai', tool: 'position_tracker',    query: 'adidas.com',          required: [] },
    { kind: 'ai', tool: 'serp_features',       query: 'running shoes',       required: [] },
    { kind: 'ai', tool: 'advertising_research',query: 'adidas.com',          required: [] },
    { kind: 'ai', tool: 'ppc_research',        query: 'adidas.com',          required: [] },
    { kind: 'ai', tool: 'pla_research',        query: 'running shoes',       required: [] },
    { kind: 'ai', tool: 'ad_clarity',          query: 'Nike',                required: [] },
    { kind: 'ai', tool: 'local_seo',           query: 'pizza near me',       required: [] },
    { kind: 'ai', tool: 'organic_research',    query: 'adidas.com',          required: [] },
    { kind: 'ai', tool: 'top_pages',           query: 'adidas.com',          required: [] },
    { kind: 'ai', tool: 'link_prospector',     query: 'adidas.com',          required: [] },
    { kind: 'ai', tool: 'social_analytics',    query: 'Nike',                required: [] },
    { kind: 'ai', tool: 'media_monitoring',    query: 'Nike',                required: [] },
    { kind: 'ai', tool: 'influencer_analysis', query: 'athletic apparel',    required: [] },
    { kind: 'ai', tool: 'perception',          query: 'Nike',                required: [] },
    { kind: 'ai', tool: 'narrative_driver',    query: 'Nike',                required: [] },
    { kind: 'ai', tool: 'press_pitch',         query: 'Sustainable fashion startup', required: [] },
    { kind: 'ai', tool: 'ad_launch',           query: 'running shoes spring launch', required: [] },
    { kind: 'ai', tool: 'ai_competitor_research', query: 'adidas.com',       required: [] },
    { kind: 'ai', tool: 'brand_performance',   query: 'Nike',                required: [] },
    { kind: 'ai', tool: 'meta_generator',      query: 'https://example.com | best seo tools', required: [] },

    // -------- real-data tools (/api/tools) --------
    { kind: 'tool', tool: 'onpage_seo',        url: 'https://www.adidas.com',       required: [] },
    { kind: 'tool', tool: 'pagespeed',         url: 'https://www.adidas.com',       required: [] },
    { kind: 'tool', tool: 'tech_stack',        url: 'https://www.splicora.ai',      required: ['technologies'], minLen: { technologies: 1 } },
    { kind: 'tool', tool: 'schema_check',      url: 'https://www.adidas.com',       required: [] },
    { kind: 'tool', tool: 'robots_audit',      url: 'https://www.adidas.com',       required: [] },
    { kind: 'tool', tool: 'redirect_chain',    url: 'https://www.adidas.com',       required: [] },
    { kind: 'tool', tool: 'mixed_content',     url: 'https://www.adidas.com',       required: [] },
    { kind: 'tool', tool: 'hreflang_checker',  url: 'https://www.adidas.com',       required: [] },
    { kind: 'tool', tool: 'sitemap_validator', url: 'https://www.adidas.com/sitemap.xml', required: [] },
    { kind: 'tool', tool: 'http_headers',      url: 'https://www.adidas.com',       required: [] }
];

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------
function getPath(obj, path) {
    if (!obj || typeof obj !== 'object') return undefined;
    return path.split('.').reduce((acc, k) => (acc == null ? undefined : acc[k]), obj);
}

function formatDuration(ms) {
    if (ms < 1000) return ms + 'ms';
    return (ms / 1000).toFixed(1) + 's';
}

async function fetchWithTimeout(url, options, timeoutMs) {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(new Error('timeout')), timeoutMs);
    try {
        return await fetch(url, { ...options, signal: controller.signal });
    } finally { clearTimeout(t); }
}

async function runCase(tc) {
    const started = Date.now();
    const endpoint = tc.kind === 'ai' ? '/api/premium-ai' : '/api/tools';
    const body = tc.kind === 'ai'
        ? { type: tc.tool, query: tc.query }
        : { type: tc.tool, url: tc.url };

    try {
        const res = await fetchWithTimeout(BASE_URL + endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        }, TIMEOUT_MS);

        const elapsed = Date.now() - started;
        if (!res.ok) {
            const text = await res.text().catch(() => '');
            return { ...tc, ok: false, status: res.status, elapsed, error: 'HTTP ' + res.status + (text ? ': ' + text.slice(0, 200) : '') };
        }
        const json = await res.json().catch(err => ({ _parseError: err.message }));
        if (json._parseError) return { ...tc, ok: false, status: res.status, elapsed, error: 'Malformed JSON: ' + json._parseError };
        if (json.error) return { ...tc, ok: false, status: res.status, elapsed, error: 'API error: ' + json.error };
        const payload = json.data || json;

        // Validate required fields
        const missing = [];
        for (const f of (tc.required || [])) {
            const v = getPath(payload, f);
            if (v === undefined || v === null) missing.push(f);
        }
        // Validate min array lengths
        const short = [];
        for (const [f, min] of Object.entries(tc.minLen || {})) {
            const v = getPath(payload, f);
            if (!Array.isArray(v) || v.length < min) short.push(`${f} (${Array.isArray(v) ? v.length : 'missing'}/${min})`);
        }
        const ok = !missing.length && !short.length;
        return { ...tc, ok, status: res.status, elapsed, missing, short, size: JSON.stringify(payload).length };
    } catch (e) {
        return { ...tc, ok: false, status: 0, elapsed: Date.now() - started, error: e.message || String(e) };
    }
}

// Parallel runner with concurrency cap
async function runAll(cases, concurrency) {
    const results = [];
    let idx = 0;
    async function worker(id) {
        while (idx < cases.length) {
            const i = idx++;
            const tc = cases[i];
            process.stdout.write(`  [${i+1}/${cases.length}] ${tc.tool}… `);
            const r = await runCase(tc);
            results.push(r);
            const tag = r.ok ? '✅' : '❌';
            const detail = r.ok
                ? `${tag} ${formatDuration(r.elapsed)} (${(r.size/1024).toFixed(1)}KB)`
                : `${tag} ${formatDuration(r.elapsed)} — ${r.error || ('missing: ' + (r.missing || []).join(',') + (r.short?.length ? '; short: ' + r.short.join(',') : ''))}`;
            process.stdout.write(detail + '\n');
        }
    }
    await Promise.all(Array.from({ length: Math.min(concurrency, cases.length) }, (_, i) => worker(i)));
    return results;
}

// -----------------------------------------------------------------------------
// Main
// -----------------------------------------------------------------------------
const runSet = ONLY ? CASES.filter(c => ONLY.includes(c.tool)) : CASES;
if (!runSet.length) {
    console.error('No test cases matched filter:', ONLY);
    process.exit(2);
}

console.log(`\n🚦 MetricVault smoke test`);
console.log(`   base  : ${BASE_URL}`);
console.log(`   cases : ${runSet.length}${ONLY ? ' (filtered)' : ''}`);
console.log(`   concur: ${CONCURRENCY}`);
console.log(`   to/ms : ${TIMEOUT_MS}\n`);

const start = Date.now();
const results = await runAll(runSet, CONCURRENCY);
const total = Date.now() - start;

const passed = results.filter(r => r.ok);
const failed = results.filter(r => !r.ok);
console.log(`\n────────────────────────────────────────`);
console.log(`Results: ${passed.length}/${results.length} passed  ·  total ${formatDuration(total)}`);
if (failed.length) {
    console.log(`\n❌ Failures (${failed.length}):`);
    for (const f of failed) {
        console.log(`   - ${f.tool}: ${f.error || 'missing: ' + (f.missing || []).join(',')}${f.short?.length ? ' | short: ' + f.short.join(',') : ''}`);
    }
}
if (passed.length) {
    const avg = Math.round(passed.reduce((s, r) => s + r.elapsed, 0) / passed.length);
    const totKb = passed.reduce((s, r) => s + (r.size || 0), 0) / 1024;
    console.log(`\n✅ Passing tools: ${passed.map(p => p.tool).join(', ')}`);
    console.log(`   avg latency: ${avg}ms · total payload: ${totKb.toFixed(1)}KB`);
}

process.exit(failed.length ? 1 : 0);
