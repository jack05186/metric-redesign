#!/usr/bin/env node
// -----------------------------------------------------------------------------
// Source-level guard
// -----------------------------------------------------------------------------
// Catches the class of bug that killed production on 2026-04-20 (commits
// 8195aea -> aa540e5): a literal closing-body or closing-script tag written
// inside a JavaScript template literal can be matched by any HTML rewriter
// that does `string.replace('</body>', ...)`. If the rewriter injects a
// closing-script tag there, the browser's script parser terminates early
// and triggers SyntaxError: Unexpected end of input — which breaks every
// inline-scripted feature on the page, including auth, leaving the whole
// site unclickable.
//
// This guard scans dashboard.html (and any other target HTML) for any
// closing-body, closing-html, or closing-script tag that appears INSIDE a
// <script> block. If it finds one, it fails loudly with a clear message
// pointing at the line.
//
// Usage:
//   node tests/guard.mjs                   # scans default targets
//   node tests/guard.mjs path/to/file.html # scans a specific file
//
// Exit codes:
//   0  clean
//   1  found at least one offending tag
// -----------------------------------------------------------------------------

import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

const DEFAULT_TARGETS = ['dashboard.html', 'index.html', 'admin.html', 'login.html'];

// Patterns the HTML rewriter / parser cares about inside a <script> block.
// These should NEVER appear as literal source in any inline <script> body.
const BAD_PATTERNS = [
    // Closing body tag — matched by any `replace('</body>', ...)` rewriter
    { pattern: /<\/body\b/gi, name: 'closing-body tag' },
    // Closing html tag — less critical but still tripwire
    { pattern: /<\/html\b/gi, name: 'closing-html tag' },
    // Closing script tag — triggers HTML parser to terminate script early
    { pattern: /<\/script\b/gi, name: 'closing-script tag' }
];

// Extract all <script> block contents with their file offsets.
function extractScriptBlocks(html) {
    const blocks = [];
    const re = /<script(?![^>]*\bsrc=)(?![^>]*type=["']application\/(?:json|ld\+json))[^>]*>([\s\S]*?)<\/script>/g;
    let m;
    while ((m = re.exec(html)) !== null) {
        blocks.push({
            startOffset: m.index + m[0].indexOf(m[1]),
            content: m[1]
        });
    }
    return blocks;
}

function offsetToLine(html, offset) {
    return html.slice(0, offset).split('\n').length;
}

function scanFile(filePath) {
    if (!existsSync(filePath)) return { file: filePath, skipped: true };
    const html = readFileSync(filePath, 'utf8');
    const blocks = extractScriptBlocks(html);
    const findings = [];
    for (const block of blocks) {
        for (const { pattern, name } of BAD_PATTERNS) {
            let m;
            pattern.lastIndex = 0;
            while ((m = pattern.exec(block.content)) !== null) {
                const absOffset = block.startOffset + m.index;
                findings.push({
                    file: filePath,
                    line: offsetToLine(html, absOffset),
                    column: absOffset - html.lastIndexOf('\n', absOffset),
                    name,
                    match: m[0],
                    context: html.slice(Math.max(0, absOffset - 40), absOffset + 80).replace(/\n/g, ' ⏎ ')
                });
            }
        }
    }
    return { file: filePath, findings };
}

const targets = process.argv.slice(2).length
    ? process.argv.slice(2).map(p => resolve(REPO_ROOT, p))
    : DEFAULT_TARGETS.map(p => resolve(REPO_ROOT, p));

console.log(`🛡  Source-level guard — scanning ${targets.length} file(s)\n`);

let totalFindings = 0;
for (const target of targets) {
    const result = scanFile(target);
    if (result.skipped) {
        console.log(`   · ${target.replace(REPO_ROOT + '/', '')} — skipped (not found)`);
        continue;
    }
    if (!result.findings.length) {
        console.log(`   ✅ ${target.replace(REPO_ROOT + '/', '')} — clean`);
        continue;
    }
    totalFindings += result.findings.length;
    console.log(`   ❌ ${target.replace(REPO_ROOT + '/', '')} — ${result.findings.length} issue(s):`);
    for (const f of result.findings) {
        console.log(`      line ${f.line}: ${f.name} "${f.match}" inside a <script> block`);
        console.log(`         ...${f.context}...`);
    }
}

console.log('');
if (totalFindings === 0) {
    console.log('All clean. No closing-body/html/script tags found inside any <script> block.');
    process.exit(0);
} else {
    console.log(`❌ FAIL: ${totalFindings} tripwire tag(s) found inside <script> blocks.`);
    console.log(`   Any HTML rewriter that does a naive string.replace on these tags`);
    console.log(`   will match INSIDE your inline script and break the page.`);
    console.log(`   Fix: split the offending tag across string concatenation, e.g.`);
    console.log(`        const CLOSE_BODY = '</' + 'body>';  // then use \${CLOSE_BODY}`);
    process.exit(1);
}
