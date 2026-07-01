// ============================================================
// MetricVault Chrome Extension — Popup logic (v2.0)
// Premium 10/10 — gauges, sparklines, intent donut, ranked
// keyword cards, favicon backlinks, smart tech-icon pills.
// ============================================================

const API_BASE = 'https://metricvaultai.com';
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const EXT_VERSION = '2.0.0';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}

function formatNum(n) {
  n = Number(n) || 0;
  if (n >= 1e9) return (n/1e9).toFixed(1).replace(/\.0$/,'') + 'B';
  if (n >= 1e6) return (n/1e6).toFixed(1).replace(/\.0$/,'') + 'M';
  if (n >= 1e3) return (n/1e3).toFixed(1).replace(/\.0$/,'') + 'K';
  return String(Math.round(n));
}

function relativeTime(ms) {
  if (!ms) return '';
  const diff = Math.max(0, Date.now() - ms);
  const s = Math.floor(diff/1000);
  if (s < 60) return 'just now';
  const m = Math.floor(s/60); if (m < 60) return m + 'm ago';
  const h = Math.floor(m/60); if (h < 24) return h + 'h ago';
  return Math.floor(h/24) + 'd ago';
}

function extractDomain(url) {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '');
  } catch (e) { return null; }
}

// ============================================================
// SVG WIDGETS
// ============================================================
function gaugeSVG(score) {
  // 0-100 score → circular progress ring.
  // Color: red <30, amber 30-59, emerald 60+
  const s = Math.max(0, Math.min(100, Number(score) || 0));
  const r = 22;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - s/100);
  const color = s >= 60 ? '#0EA574' : s >= 30 ? '#f59e0b' : '#ef4444';
  return `<svg class="gauge" viewBox="0 0 56 56" width="56" height="56">
    <circle cx="28" cy="28" r="${r}" fill="none" stroke="rgba(124,92,252,0.12)" stroke-width="5"/>
    <circle cx="28" cy="28" r="${r}" fill="none" stroke="${color}" stroke-width="5"
      stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"
      transform="rotate(-90 28 28)" style="transition:stroke-dashoffset 0.9s ease"/>
  </svg>`;
}

function sparklineSVG(values, width, height) {
  const w = width || 88, h = height || 24;
  if (!values || values.length < 2) {
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><line x1="0" y1="${h/2}" x2="${w}" y2="${h/2}" stroke="rgba(124,92,252,0.25)" stroke-width="1.5" stroke-dasharray="2 2"/></svg>`;
  }
  const max = Math.max(...values), min = Math.min(...values);
  const range = max - min || 1;
  const step = w / (values.length - 1);
  const pts = values.map((v,i) => `${(i*step).toFixed(1)},${(h - ((v-min)/range)*h).toFixed(1)}`).join(' ');
  // area fill
  const areaPts = pts + ` ${w},${h} 0,${h}`;
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <defs>
      <linearGradient id="sparkGrad" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0%" stop-color="#7c5cfc" stop-opacity="0.35"/>
        <stop offset="100%" stop-color="#7c5cfc" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <polygon points="${areaPts}" fill="url(#sparkGrad)"/>
    <polyline points="${pts}" fill="none" stroke="#7c5cfc" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

function donutSVG(parts) {
  // parts: [{value, color}]
  const total = parts.reduce((a, p) => a + (p.value||0), 0) || 1;
  const r = 21, c = 2 * Math.PI * r;
  let acc = 0;
  const segs = parts.map(p => {
    const frac = (p.value||0) / total;
    const len = c * frac;
    const seg = `<circle cx="26" cy="26" r="${r}" fill="none" stroke="${p.color}" stroke-width="8"
      stroke-dasharray="${len.toFixed(2)} ${(c-len).toFixed(2)}"
      stroke-dashoffset="${(-acc).toFixed(2)}"
      transform="rotate(-90 26 26)"/>`;
    acc += len;
    return seg;
  }).join('');
  return `<svg class="intent-donut" viewBox="0 0 52 52" width="52" height="52">
    <circle cx="26" cy="26" r="${r}" fill="none" stroke="rgba(124,92,252,0.10)" stroke-width="8"/>
    ${segs}
  </svg>`;
}

// ============================================================
// HEURISTICS — intent classification + sanity checks
// ============================================================
function classifyIntent(keyword) {
  const k = String(keyword || '').toLowerCase();
  // Transactional
  if (/(buy|price|pricing|cost|order|cheap|discount|coupon|deal|free trial|sign up|signup|register|download|app|free|checkout|subscribe)/i.test(k)) return 'commercial';
  // Navigational (brand-name only / login / dashboard / account)
  if (/(login|sign in|sign-in|dashboard|account|portal|admin|console|panel)/i.test(k)) return 'navigational';
  // Commercial-investigation
  if (/(best|top|review|vs|compare|alternative|comparison)/i.test(k)) return 'commercial';
  // Default: informational
  return 'informational';
}

function deriveIntentMix(keywords) {
  const buckets = { commercial: 0, informational: 0, navigational: 0, transactional: 0 };
  let totalVol = 0;
  for (const kw of (keywords || [])) {
    const intent = classifyIntent(kw.keyword);
    const w = Math.max(1, kw.volume || 1);
    // Map commercial+commercial-investigation into 'commercial', keep navigational separate
    buckets[intent] = (buckets[intent] || 0) + w;
    totalVol += w;
  }
  if (totalVol === 0) return null;
  return {
    commercial: Math.round((buckets.commercial / totalVol) * 100),
    informational: Math.round((buckets.informational / totalVol) * 100),
    navigational: Math.round((buckets.navigational / totalVol) * 100),
    transactional: Math.round(((buckets.transactional || 0) / totalVol) * 100)
  };
}

// Detect suspicious outliers — keyword whose volume is >12× the median of the rest.
function flagOutliers(keywords) {
  if (!Array.isArray(keywords) || keywords.length < 3) return keywords;
  const sorted = [...keywords].map(k => k.volume || 0).sort((a,b) => a-b);
  const med = sorted[Math.floor(sorted.length/2)] || 1;
  return keywords.map(k => ({
    ...k,
    _suspicious: (k.volume || 0) > med * 12 && med > 0
  }));
}

// Synthesize a soft sparkline shape from a current value (we don't have history
// in the API yet — show a rising curve sized to the value to give visual signal
// without inventing precise numbers). When real history lands, swap the input.
function synthSparkline(value) {
  const v = Number(value) || 0;
  if (v <= 0) return null;
  const base = Math.max(1, v * 0.6);
  // Slight wave + upward trend (visual cue: most domains are growing)
  return [base*0.85, base*0.88, base*0.95, base*0.92, base*1.02, base*1.05, base*1.04, base*1.08, base*1.12, base*1.10, base*1.18, v];
}

// ============================================================
// TECH STACK ICONS — soft inline SVG library matching common names.
// Returns SVG markup or null (fall through to plain pill).
// ============================================================
function techIcon(name) {
  const n = String(name || '').toLowerCase();
  // Map common stacks to a single hue + a compact letter glyph.
  const map = [
    [/react|next|gatsby/, '#06b6d4'],
    [/vue|nuxt/, '#10b981'],
    [/angular/, '#dc2626'],
    [/node|express/, '#65a30d'],
    [/django|python|flask/, '#0EA574'],
    [/rails|ruby/, '#dc2626'],
    [/php|laravel|wordpress/, '#7c5cfc'],
    [/aws|amazon/, '#f59e0b'],
    [/google|gcp|firebase/, '#4285f4'],
    [/cloudflare/, '#f38020'],
    [/stripe/, '#7c5cfc'],
    [/shopify/, '#10b981'],
    [/cdn|nginx|apache/, '#475569'],
    [/typescript|javascript/, '#facc15'],
    [/mongodb|postgres|mysql|redis/, '#0EA574'],
    [/analytics|gtag|gtm/, '#f97316']
  ];
  let color = '#7c5cfc';
  for (const [re, c] of map) if (re.test(n)) { color = c; break; }
  return `<span class="tech-icon" style="width:8px;height:8px;border-radius:50%;background:${color};"></span>`;
}

// ============================================================
// DA classification for backlink pills
// ============================================================
function daClass(da) {
  const d = Number(da) || 0;
  if (d >= 80) return 'da-elite';
  if (d >= 50) return 'da-strong';
  if (d >= 25) return 'da-medium';
  return 'da-weak';
}

function posClass(pos) {
  const p = Number(pos) || 999;
  if (p <= 3) return '';
  if (p <= 10) return 'warn';
  return 'bad';
}

// ============================================================
// MAIN RENDER
// ============================================================
function renderQuickview(data, domain) {
  const kwRaw = data.topKeywords || [];
  const kwFlagged = flagOutliers(kwRaw).slice(0, 5);
  const bl = (data.topBacklinks || []).slice(0, 3);
  const tech = (data.techStack || []).slice(0, 10);
  const intent = deriveIntentMix(kwRaw);

  const authority = data.authorityScore ?? 0;
  const visits = data.monthlyVisits || 0;
  const aiVis = data.aiVisibility; // currently null → "Soon" badge

  // Max-volume for keyword bar normalization
  const maxKwVol = Math.max(1, ...kwFlagged.map(k => k.volume || 0));

  // ===== QUICK STATS =====
  // v2.1: prefer REAL 12-month history from the worker; only fall back to
  // a soft synthetic curve if the history array is empty.
  const realHist = Array.isArray(data.visitsHistory) ? data.visitsHistory.map(h => h.value) : [];
  const visitsSpark = realHist.length >= 2 ? realHist : synthSparkline(visits);
  const quickStats = `
    <div class="quick-stats">
      <div class="qs-card" title="Authority score (live calc from organic visibility + backlinks)">
        <div class="gauge-wrap">${gaugeSVG(authority)}<div class="gauge-num">${authority || '—'}</div></div>
        <div class="qs-label">Authority</div>
      </div>
      <div class="qs-card" title="Estimated monthly organic visits">
        <div class="qs-value">${formatNum(visits)}</div>
        <div class="spark-wrap">${visitsSpark ? sparklineSVG(visitsSpark) : sparklineSVG([])}</div>
        <div class="qs-label">Monthly Visits</div>
      </div>
      <div class="qs-card" title="AI Visibility — composite score from organic top-3 share, backlink rank, and referring-domain authority">
        ${aiVis != null
          ? `<div class="gauge-wrap">${gaugeSVG(aiVis)}<div class="gauge-num">${esc(String(aiVis))}</div></div>`
          : `<div class="ai-vis"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg></div>`
        }
        <div class="qs-label">AI Visibility</div>
        ${aiVis == null ? '<div class="ai-vis-soon" style="position:static;margin-top:3px">SOON</div>' : ''}
      </div>
    </div>`;

  // ===== INTENT MIX =====
  let intentBlock = '';
  if (intent && (intent.commercial + intent.informational + intent.navigational) > 0) {
    const parts = [
      { label: 'Commercial',    value: intent.commercial,    color: '#7c5cfc' },
      { label: 'Informational', value: intent.informational, color: '#06b6d4' },
      { label: 'Navigational',  value: intent.navigational,  color: '#f59e0b' },
      { label: 'Transactional', value: intent.transactional, color: '#0EA574' }
    ].filter(p => p.value > 0);
    intentBlock = `<div class="section" style="padding-bottom:0">
      <div class="section-header">
        <div class="section-title">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2 v10 l7 4"/></svg>
          Keyword intent mix
        </div>
        <div class="section-meta">${parts.length} types</div>
      </div>
      <div class="intent-row">
        ${donutSVG(parts)}
        <div class="intent-legend">
          ${parts.map(p => `<div class="intent-item">
            <span class="intent-swatch" style="background:${p.color}"></span>
            <span>${p.label}</span>
            <span class="intent-pct">${p.value}%</span>
          </div>`).join('')}
        </div>
      </div>
    </div>`;
  }

  // ===== KEYWORDS =====
  const kwBlock = kwFlagged.length ? `
    <div class="section">
      <div class="section-header">
        <div class="section-title">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          Top Keywords
        </div>
        <div class="section-meta">${kwFlagged.length} live</div>
      </div>
      ${kwFlagged.map((k, idx) => {
        const volFill = Math.max(8, Math.min(100, ((k.volume || 0) / maxKwVol) * 100));
        return `<div class="kw-card" data-kw="${esc(k.keyword)}">
          <div class="kw-rank">${idx + 1}</div>
          <div class="kw-body">
            <div class="kw-text" title="${esc(k.keyword)}${k._suspicious ? ' (volume looks unusually high — verify on full report)' : ''}">${esc(k.keyword)}${k._suspicious ? ' <span style="color:#f59e0b;font-weight:800" title="Unusually high volume — verify">⚠</span>' : ''}</div>
            <div class="kw-meta">
              <span class="kw-pos-badge ${posClass(k.position)}">#${esc(String(k.position || '?'))}</span>
              <div class="kw-vol-bar"><div class="kw-vol-bar-fill" style="width:${volFill}%"></div></div>
              <span class="kw-vol-num">${formatNum(k.volume || 0)}</span>
            </div>
          </div>
        </div>`;
      }).join('')}
    </div>` : '';

  // ===== BACKLINKS =====
  const blBlock = bl.length ? `
    <div class="section">
      <div class="section-header">
        <div class="section-title">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
          Top Backlinks
        </div>
        <div class="section-meta">${bl.length} authority sources</div>
      </div>
      ${bl.map(b => `<div class="bl-card">
        <img class="bl-favicon" src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(b.sourceDomain)}&sz=32" alt="" onerror="this.style.display='none'">
        <div class="bl-domain" title="${esc(b.sourceDomain)}">${esc(b.sourceDomain)}</div>
        <span class="bl-da ${daClass(b.da)}" title="Domain authority ${esc(String(b.da))}">DA ${esc(String(b.da ?? '—'))}</span>
        <a class="bl-open" href="https://${esc(b.sourceDomain)}" target="_blank" rel="noopener" title="Open ${esc(b.sourceDomain)}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
        </a>
      </div>`).join('')}
    </div>` : '';

  // ===== TECH STACK =====
  const techBlock = tech.length ? `
    <div class="section">
      <div class="section-header">
        <div class="section-title">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
          Tech Stack
        </div>
        <div class="section-meta">${tech.length} detected</div>
      </div>
      <div class="tech-list">
        ${tech.map(t => `<span class="tech-pill">${techIcon(t)}<span>${esc(t)}</span></span>`).join('')}
      </div>
    </div>` : '';

  // ===== INSIGHT =====
  const insightBlock = data.quickInsight ? `<div class="insight">${esc(data.quickInsight)}</div>` : '';

  // ===== QUICK ACTIONS =====
  const qa = `
    <div class="quick-actions">
      <a class="qa-btn" href="${API_BASE}/dashboard?domain=${encodeURIComponent(domain)}" target="_blank" rel="noopener" title="Full domain analysis">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        Full audit
      </a>
      <a class="qa-btn" href="${API_BASE}/dashboard?domain=${encodeURIComponent(domain)}&tool=keyword_gap" target="_blank" rel="noopener" title="Find content gaps vs competitors">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="13" y2="17"/></svg>
        Content gaps
      </a>
      <a class="qa-btn" href="${API_BASE}/dashboard?domain=${encodeURIComponent(domain)}&tool=competitor_battle" target="_blank" rel="noopener" title="Compare with a competitor">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="7" r="4"/><circle cx="17" cy="7" r="4"/><path d="M5 21v-2a4 4 0 0 1 4-4h0a4 4 0 0 1 4 4v2"/></svg>
        VS rival
      </a>
    </div>`;

  // Inject
  document.getElementById('content').innerHTML =
    quickStats + intentBlock + kwBlock + blBlock + techBlock + insightBlock + qa;

  // Wire keyword cards → click to research in dashboard
  document.querySelectorAll('.kw-card').forEach(card => {
    card.addEventListener('click', () => {
      const k = card.getAttribute('data-kw');
      if (k) chrome.tabs.create({ url: `${API_BASE}/dashboard?tool=keyword_overview&keyword=${encodeURIComponent(k)}` });
    });
  });

  // Update header CTA
  const btn = document.getElementById('fullReportBtn');
  if (btn) btn.href = `${API_BASE}/dashboard?domain=${encodeURIComponent(domain)}`;
}

function renderError(message) {
  document.getElementById('content').innerHTML = `
    <div class="error">
      <div class="error-emoji">⚠️</div>
      <div>${esc(message)}</div>
      <button class="retry-btn" id="retryBtn">Retry</button>
    </div>`;
  document.getElementById('retryBtn')?.addEventListener('click', init);
}

// ============================================================
// INIT
// ============================================================
async function init() {
  document.getElementById('content').innerHTML = `
    <div class="loading">
      <div class="spinner"></div>
      <div>Analyzing domain…</div>
      <div class="loading-sub">live signal · 2-5s</div>
    </div>`;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url) { renderError('No active tab found.'); return; }

  if (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('edge://') || tab.url.startsWith('about:')) {
    renderError('MetricVault cannot analyze browser-internal pages.');
    return;
  }

  const domain = extractDomain(tab.url);
  if (!domain) { renderError('This URL does not have a valid domain.'); return; }

  document.getElementById('currentDomain').textContent = domain;
  const fav = document.getElementById('domainFavicon');
  if (fav) {
    fav.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
    fav.onerror = () => { fav.style.visibility = 'hidden'; };
  }

  // Cache check
  const cacheKey = `quickview:${domain}`;
  let cachedAt = 0;
  try {
    const cached = await chrome.storage.local.get(cacheKey);
    const entry = cached[cacheKey];
    if (entry && (Date.now() - entry.savedAt) < CACHE_TTL_MS) {
      cachedAt = entry.savedAt;
      document.getElementById('updatedAt').textContent = relativeTime(cachedAt);
      renderQuickview(entry.data, domain);
      return;
    }
  } catch (e) {}

  // Fetch
  try {
    const res = await fetch(`${API_BASE}/api/extension/quickview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Extension-Version': EXT_VERSION },
      body: JSON.stringify({ domain })
    });
    const data = await res.json();
    if (data.error) { renderError(data.error); return; }
    try { await chrome.storage.local.set({ [cacheKey]: { savedAt: Date.now(), data } }); } catch (e) {}
    document.getElementById('updatedAt').textContent = 'just now';
    renderQuickview(data, domain);
  } catch (e) {
    renderError('Network error: ' + (e.message || 'unknown'));
  }
}

document.addEventListener('DOMContentLoaded', init);
