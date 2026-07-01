// ============================================================
// MetricVault Chrome Extension — SERP overlay
// ------------------------------------------------------------
// On google.com/search and bing.com/search result pages, add a
// small MetricVault badge next to each result showing the
// domain's authority score. Click the badge → deep link into
// MetricVault's Domain Overview.
//
// Uses a lazy-evaluation pattern: badges render as "loading"
// immediately, then populate as the API responds.
// ============================================================

const API_BASE = 'https://metricvaultai.com';
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 min

function extractDomain(url) {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '');
  } catch (e) { return null; }
}

// Scoped cache — avoid hammering the API if the same domain shows multiple times
const pending = new Map(); // domain → Promise<data>
async function getQuickview(domain) {
  if (pending.has(domain)) return pending.get(domain);
  const p = (async () => {
    // Check chrome.storage cache
    try {
      const key = `quickview:${domain}`;
      const cached = await chrome.storage.local.get(key);
      const entry = cached[key];
      if (entry && (Date.now() - entry.savedAt) < CACHE_TTL_MS) return entry.data;
    } catch (e) {}
    // Fetch
    try {
      const res = await fetch(`${API_BASE}/api/extension/quickview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Extension-Version': '1.0.0' },
        body: JSON.stringify({ domain })
      });
      const data = await res.json();
      if (!data.error) {
        try { await chrome.storage.local.set({ [`quickview:${domain}`]: { savedAt: Date.now(), data } }); } catch (e) {}
      }
      return data;
    } catch (e) { return { error: e.message }; }
  })();
  pending.set(domain, p);
  return p;
}

function scoreColor(score) {
  if (score >= 70) return '#0EA574';
  if (score >= 40) return '#f59e0b';
  return '#8B7EB8';
}

function makeBadge(domain) {
  const wrap = document.createElement('span');
  wrap.className = 'mv-serp-badge';
  wrap.setAttribute('data-mv-domain', domain);
  wrap.innerHTML = `
    <span class="mv-badge-icon" aria-hidden="true">M</span>
    <span class="mv-badge-label">MetricVault</span>
    <span class="mv-badge-score mv-loading">…</span>
  `;
  wrap.title = `MetricVault — Click to open ${domain} in MetricVault`;
  wrap.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    window.open(`${API_BASE}/dashboard?domain=${encodeURIComponent(domain)}`, '_blank');
  });
  // Hydrate async
  getQuickview(domain).then(data => {
    const scoreEl = wrap.querySelector('.mv-badge-score');
    if (!scoreEl) return;
    if (data && !data.error && typeof data.authorityScore === 'number') {
      scoreEl.textContent = data.authorityScore;
      scoreEl.style.background = scoreColor(data.authorityScore);
      scoreEl.classList.remove('mv-loading');
      wrap.title = `${domain} · Authority ${data.authorityScore} · Monthly visits ${data.monthlyVisits ? formatNum(data.monthlyVisits) : '?'} · Click for full report`;
    } else {
      scoreEl.textContent = '?';
      scoreEl.classList.remove('mv-loading');
    }
  });
  return wrap;
}

function formatNum(n) {
  n = Number(n) || 0;
  if (n >= 1e9) return (n/1e9).toFixed(1) + 'B';
  if (n >= 1e6) return (n/1e6).toFixed(1) + 'M';
  if (n >= 1e3) return (n/1e3).toFixed(1) + 'K';
  return String(Math.round(n));
}

function decorateResults() {
  // Google: each result is typically a .g div with an h3 inside + an anchor
  // Bing: .b_algo li
  const isGoogle = location.hostname === 'www.google.com';
  const isBing = location.hostname === 'www.bing.com';
  let results = [];
  if (isGoogle) {
    results = Array.from(document.querySelectorAll('div.g, div[data-hveid][data-ved]')).filter(el => {
      // Skip already-decorated or non-organic results
      if (el.querySelector('.mv-serp-badge')) return false;
      if (!el.querySelector('h3')) return false;
      return true;
    });
  } else if (isBing) {
    results = Array.from(document.querySelectorAll('li.b_algo')).filter(el => !el.querySelector('.mv-serp-badge'));
  }
  for (const el of results) {
    const anchor = el.querySelector('a[href^="http"]');
    if (!anchor) continue;
    const domain = extractDomain(anchor.href);
    if (!domain) continue;
    // Skip obvious non-organic (Google's internal or ads)
    if (/^google\.com$|googleadservices/.test(domain)) continue;
    // Find the title (h3) or cite element to attach the badge next to
    const title = el.querySelector('h3');
    if (!title || title.querySelector('.mv-serp-badge')) continue;
    const badge = makeBadge(domain);
    // Attach right after the <h3>
    title.appendChild(badge);
  }
}

// Initial decoration + re-run on DOM changes (Google loads more results via JS)
const decorate = () => { try { decorateResults(); } catch (e) { console.warn('MV decorate failed', e); } };
decorate();
// Watch for new result nodes
const obs = new MutationObserver(() => { decorate(); });
obs.observe(document.body, { childList: true, subtree: true });
