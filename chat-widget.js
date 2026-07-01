/* ============================================================================
   MetricVault Assistant — Premium in-app AI chat (v: premium-r1)
   ----------------------------------------------------------------------------
   ONE engine powers three surfaces, all backed by the REAL /api/analyst
   GPT-4o endpoint (quota-gated server side):
     1. Floating panel   — bottom-right glass panel (dockable to sidebar)
     2. Sidebar dock      — same panel pinned to the right as a tall column
     3. Full dedicated view — rebuilds #analystChatCard (Analyst AI section)

   This file replaces the old static keyword-FAQ widget AND supersedes the
   inline floating-copilot bubble (#mvCopilotRoot is removed on load) so there
   is exactly ONE assistant, with no duplicate bubbles or empty space.

   Honesty: replies come from GPT-4o and are labelled as AI. Anything inserted
   into a report is stamped as an AI note, never as live measured data.
   ============================================================================ */
(function () {
  'use strict';

  if (window.__mvAssistantLoaded) return;
  window.__mvAssistantLoaded = true;

  // ---------------------------------------------------------------------------
  // Constants
  // ---------------------------------------------------------------------------
  var MODEL_LABEL = 'GPT-4o';
  var HISTORY_KEY = 'mv_analyst_history_v1';     // shared with legacy code
  var RECENT_TOOLS_KEY = 'mv_recent_tools_v1';
  var SETTINGS_KEY = 'mv_assistant_settings_v1';
  var NOTES_KEY = 'mv_assistant_notes_v1';
  var DOCK_KEY = 'mv_assistant_dock_v1';
  var BRAND = '#7c5cfc';
  var BRAND2 = '#D946A8';

  // Per-tool accent colours (section id without the "section-" prefix).
  var ACCENTS = {
    'content-optimizer': '#10b981',
    'keyword-gap': '#f59e0b',
    'content-gap': '#f59e0b',
    'press-pitch': '#ec4899',
    'ad-launch': '#C49A3C',
    'domain-overview': '#7c5cfc',
    'keyword-magic': '#a855f7',
    'keyword-overview': '#a855f7',
    'site-audit': '#0ea5e9',
    'backlink-profile': '#06b6d4',
    'ai-visibility': '#8b5cf6',
    'brand-monitor': '#ef4444',
    'competitor-battle': '#ef4444',
    'audience-overlap': '#14b8a6',
    'traffic-intel': '#3b82f6',
    'seo-brief-generator': '#22c55e',
    'topic-research': '#eab308',
    'analyst-ai': '#8b5cf6',
    'content-ai': '#22c55e'
  };

  // Friendly emoji per tool for the context chip.
  var EMOJIS = {
    'content-optimizer': '🎯',
    'keyword-gap': '🔑',
    'press-pitch': '📣',
    'ad-launch': '🚀',
    'ai-visibility': '🤖',
    'analyst-ai': '🤖',
    'content-ai': '✍️'
  };

  // Always-on quick-action toolbar. {label, build(ctx) -> prompt}
  var QUICK_ACTIONS = [
    { icon: '📝', label: 'Summarize report',
      build: function (c) { return 'Summarize the ' + c.label + ' report' + (c.target ? ' for ' + c.target : '') + ' in 4-5 bullet points: the key findings, what they mean, and the single most important takeaway.'; } },
    { icon: '🔍', label: 'Find content gaps',
      build: function (c) { return 'Based on the ' + c.label + (c.target ? ' for ' + c.target : '') + ', what are the biggest content gaps I should fill, and which MetricVault tools should I run to confirm them?'; } },
    { icon: '✉️', label: 'Generate pitch email',
      build: function (c) { return 'Write a short, compelling outreach / press-pitch email' + (c.target ? ' for ' + c.target : '') + ' based on what this report shows. Keep it under 150 words with a strong subject line.'; } },
    { icon: '⚔️', label: 'Analyze competitor',
      build: function (c) { return 'Who is the top competitor I should worry about' + (c.target ? ' for ' + c.target : '') + ' and how am I losing to them? Recommend the exact tools to run a head-to-head.'; } }
  ];

  // Context-aware suggested prompts (chips above the input), keyed by section id.
  var SUGGESTIONS = {
    'content-optimizer': ['Show top 3 content gaps', 'Generate an optimized title', 'Explain this score', 'Compare with Semrush'],
    'keyword-gap': ['Which keyword gaps are quick wins?', 'Prioritize these by difficulty', 'Build a content plan from these gaps', 'How do I close the gap fastest?'],
    'press-pitch': ['Polish my pitch draft', 'Suggest better outlets', 'Make the subject line stronger', 'What angle will land best?'],
    'ad-launch': ['Which keywords should I bid on?', 'Critique my ad copy', 'What budget should I start with?', 'Build a 30-day test plan'],
    'ai-visibility': ['How do I rank in ChatGPT answers?', 'Why am I missing from AI results?', 'What content wins AI citations?', 'Compare my AI visibility to rivals'],
    'domain-overview': ['What are my biggest opportunities?', 'Where am I losing traffic?', 'Who are my real competitors?', 'What should I fix first?'],
    'analyst-ai': ['What is the #1 thing I should fix?', 'Find 20 keyword gaps for me', 'Audit my AI search visibility', 'Rank my top 3 competitors'],
    'content-ai': ['Outline an article on this topic', 'Expand this into H2/H3 sections', 'What subtopics am I missing?', 'Turn this into a content brief']
  };
  var DEFAULT_SUGGESTIONS = ['What should I focus on first?', 'Explain these results simply', 'What are my quick wins?', 'Recommend my next move'];

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------
  var state = {
    open: false,
    docked: false,
    busy: false,
    history: loadHistory()
  };
  var settings = loadSettings();

  function loadHistory() {
    try { var h = JSON.parse(sessionStorage.getItem(HISTORY_KEY) || '[]'); return Array.isArray(h) ? h : []; }
    catch (e) { return []; }
  }
  function persistHistory() {
    try { sessionStorage.setItem(HISTORY_KEY, JSON.stringify(state.history.slice(-40))); } catch (e) {}
  }
  function loadSettings() {
    try { return Object.assign({ enterToSend: true, voice: true }, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); }
    catch (e) { return { enterToSend: true, voice: true }; }
  }
  function persistSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {}
  }
  function recentTools() {
    try { return JSON.parse(sessionStorage.getItem(RECENT_TOOLS_KEY) || '[]'); } catch (e) { return []; }
  }

  // ---------------------------------------------------------------------------
  // Utilities
  // ---------------------------------------------------------------------------
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function el(tag, css, html) {
    var n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function isDark() {
    var t = document.documentElement.getAttribute('data-theme');
    return t ? t === 'dark' : true; // dashboard defaults to dark
  }
  function userEmail() {
    return (window.currentUser && window.currentUser.email) || window.mvCurrentUserEmail || '';
  }

  // ---- Lightweight, safe Markdown -> HTML (paragraphs, bold/italic, code,
  //      headings, ordered/unordered lists, tables, links). Input is escaped
  //      first so it is XSS-safe. ----
  function inlineMd(s) {
    s = s.replace(/`([^`]+)`/g, '<code class="mva-code">$1</code>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener" class="mva-link">$1</a>');
    return s;
  }
  function renderMd(src) {
    var text = esc(src == null ? '' : String(src));
    var lines = text.split('\n');
    var out = [];
    var i = 0;
    function isTableRow(l) { return /^\s*\|.*\|\s*$/.test(l); }
    function isSep(l) { return /^\s*\|?[\s:|-]+\|?\s*$/.test(l) && l.indexOf('-') !== -1; }
    while (i < lines.length) {
      var line = lines[i];
      // Table
      if (isTableRow(line) && i + 1 < lines.length && isSep(lines[i + 1])) {
        var header = line.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); });
        i += 2;
        var rows = [];
        while (i < lines.length && isTableRow(lines[i])) {
          rows.push(lines[i].trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); }));
          i++;
        }
        var th = '<tr>' + header.map(function (h) { return '<th>' + inlineMd(h) + '</th>'; }).join('') + '</tr>';
        var tb = rows.map(function (r) {
          return '<tr>' + r.map(function (c) { return '<td>' + inlineMd(c) + '</td>'; }).join('') + '</tr>';
        }).join('');
        out.push('<div class="mva-table-wrap"><table class="mva-table"><thead>' + th + '</thead><tbody>' + tb + '</tbody></table></div>');
        continue;
      }
      // Heading
      var hm = line.match(/^(#{1,6})\s+(.*)$/);
      if (hm) {
        var lvl = Math.min(hm[1].length + 2, 6);
        out.push('<div class="mva-h mva-h' + lvl + '">' + inlineMd(hm[2]) + '</div>');
        i++; continue;
      }
      // Unordered list
      if (/^\s*[-*+]\s+/.test(line)) {
        var ul = [];
        while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
          ul.push('<li>' + inlineMd(lines[i].replace(/^\s*[-*+]\s+/, '')) + '</li>');
          i++;
        }
        out.push('<ul class="mva-ul">' + ul.join('') + '</ul>');
        continue;
      }
      // Ordered list
      if (/^\s*\d+\.\s+/.test(line)) {
        var ol = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          ol.push('<li>' + inlineMd(lines[i].replace(/^\s*\d+\.\s+/, '')) + '</li>');
          i++;
        }
        out.push('<ol class="mva-ol">' + ol.join('') + '</ol>');
        continue;
      }
      // Blockquote
      if (/^\s*>\s?/.test(line)) {
        var q = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) { q.push(inlineMd(lines[i].replace(/^\s*>\s?/, ''))); i++; }
        out.push('<div class="mva-quote">' + q.join('<br>') + '</div>');
        continue;
      }
      // Blank
      if (/^\s*$/.test(line)) { i++; continue; }
      // Paragraph (gather until blank / structural)
      var para = [line];
      i++;
      while (i < lines.length && !/^\s*$/.test(lines[i]) && !isTableRow(lines[i]) &&
             !/^(#{1,6})\s+/.test(lines[i]) && !/^\s*[-*+]\s+/.test(lines[i]) && !/^\s*\d+\.\s+/.test(lines[i])) {
        para.push(lines[i]); i++;
      }
      var ptext = para.join('<br>');
      if (/^\**\s*recommendation\b/i.test(para[0])) {
        out.push('<div class="mva-rec"><span class="mva-recIcon">\u2705</span><span>' + inlineMd(ptext) + '</span></div>');
      } else {
        out.push('<p class="mva-p">' + inlineMd(ptext) + '</p>');
      }
    }
    return out.join('');
  }

  // ---------------------------------------------------------------------------
  // Context detection — which tool is the user looking at?
  // ---------------------------------------------------------------------------
  function activeSection() {
    var secs = Array.prototype.slice.call(document.querySelectorAll('.section-view'));
    return secs.filter(function (x) {
      try { return x.offsetParent !== null && getComputedStyle(x).display !== 'none'; }
      catch (e) { return false; }
    })[0] || null;
  }
  function getContext() {
    var sec = activeSection();
    var id = sec ? (sec.id || '').replace(/^section-/, '') : '';
    var label = '';
    var emoji = EMOJIS[id] || '📊';
    if (sec) {
      var h = sec.querySelector('h2.section-heading');
      // Strip leading emoji / symbols so the chip reads cleanly.
      label = h ? h.textContent.replace(/[^\x00-\x7F]+/g, '').replace(/\s+/g, ' ').trim() : '';
      if (!label) label = id.replace(/-/g, ' ').replace(/\b\w/g, function (m) { return m.toUpperCase(); });
    }
    // Current analysis target — first non-empty text input in the active section
    var target = '';
    if (sec) {
      var inp = sec.querySelector('input[type="text"], input[type="url"], input:not([type])');
      if (inp && inp.value) target = inp.value.trim();
    }
    // NOTE: only use the ACTIVE section's own input as the target — never fall
    // back to other tools' inputs, or the header would show a domain the user
    // typed in a different report (cross-contamination).
    return {
      id: id || 'analyst-ai',
      label: label || 'MetricVault',
      emoji: emoji,
      accent: ACCENTS[id] || BRAND,
      target: target,
      score: extractScore(sec)
    };
  }
  // Clean a raw input value into a short, readable target for the header.
  function cleanTarget(t) {
    t = String(t || '').trim();
    if (t.indexOf('|') > -1) t = t.split('|')[0].trim();   // "url | keyword" -> url
    t = t.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '');
    if (t.length > 40) t = t.slice(0, 39) + '…';
    return t;
  }
  function contextLine(c) {
    var t = cleanTarget(c.target);
    if (t && c.score) return 'Analyzing ' + c.label + ' for ' + t + ' — ' + c.score;
    if (t) return 'Analyzing ' + t + ' — ' + c.label;
    if (c.score && c.label && c.label !== 'MetricVault') return c.label + ' — ' + c.score;
    if (c.label && c.label !== 'MetricVault') return 'Working with ' + c.label;
    return 'Ready to help across every tool';
  }
  function suggestionsFor(c) { return SUGGESTIONS[c.id] || DEFAULT_SUGGESTIONS; }

  // Pull the headline score visible in the active report (best-effort, conservative).
  function extractScore(sec) {
    if (!sec || sec.id === 'section-analyst-ai') return '';
    try {
      var txt = (sec.innerText || '').replace(/\s+/g, ' ');
      var m = txt.match(/(\d{1,3})\s*%\s*([A-Za-z ]{0,18}?(?:score|gap|optimi[sz]ation|health|visibility))/i)
           || txt.match(/(?:score|gap|optimi[sz]ation|health|visibility)[A-Za-z :]{0,18}?(\d{1,3})\s*%/i)
           || txt.match(/\b(\d{1,3})\s*\/\s*100\b/);
      if (m) {
        var num = m[1];
        if (num && +num >= 0 && +num <= 100) return num + (/\/\s*100/.test(m[0]) && !/%/.test(m[0]) ? '/100' : '%');
      }
    } catch (e) {}
    return '';
  }
  // Snapshot the REAL on-screen report text so the backend can ground its answer in it.
  function extractReportData() {
    var sec = activeSection();
    if (!sec || sec.id === 'section-analyst-ai') return { snapshot: '', score: '' };
    var text = '';
    try {
      var hosts = sec.querySelectorAll('[id$="Results"], [id$="results"], [id$="Content"], .results');
      for (var i = 0; i < hosts.length && text.length < 3200; i++) {
        if (hosts[i].id === 'analystChatCard' || hosts[i].closest('#analystChatCard')) continue;
        var t = (hosts[i].innerText || '').trim();
        if (t && text.indexOf(t.slice(0, 40)) === -1) text += t + '\n';
      }
      if (text.trim().length < 40) text = (sec.innerText || '').trim();
    } catch (e) { text = (sec.innerText || '').trim(); }
    text = text.replace(/\n{3,}/g, '\n\n').replace(/[ \t]{2,}/g, ' ').trim().slice(0, 3200);
    return { snapshot: text, score: extractScore(sec) };
  }

  // ---------------------------------------------------------------------------
  // Styles
  // ---------------------------------------------------------------------------
  function injectStyles() {
    if (document.getElementById('mv-assistant-styles')) return;
    var s = document.createElement('style');
    s.id = 'mv-assistant-styles';
    s.textContent = [
      ':root{--mva-accent:' + BRAND + ';}',
      // Launcher bubble
      '.mva-fab{position:fixed;bottom:22px;right:22px;width:58px;height:58px;border-radius:50%;border:none;cursor:pointer;z-index:99998;display:flex;align-items:center;justify-content:center;color:#fff;font-size:25px;background:linear-gradient(135deg,' + BRAND + ',' + BRAND2 + ');box-shadow:0 10px 30px rgba(124,92,252,0.45);transition:transform .25s cubic-bezier(.34,1.56,.64,1),box-shadow .25s}',
      '.mva-fab:hover{transform:scale(1.08) rotate(-4deg);box-shadow:0 14px 38px rgba(124,92,252,0.6)}',
      '.mva-fab:active{transform:scale(.94)}',
      '.mva-fab .mva-ping{position:absolute;inset:0;border-radius:50%;border:2px solid rgba(124,92,252,.6);animation:mvaPing 2.4s ease-out infinite}',
      '@keyframes mvaPing{0%{transform:scale(1);opacity:.6}100%{transform:scale(1.7);opacity:0}}',
      // Panel shell
      '.mva-panel{position:fixed;bottom:92px;right:22px;width:464px;max-width:calc(100vw - 32px);height:auto;max-height:min(680px,calc(100vh - 120px));z-index:99998;display:flex;flex-direction:column;border-radius:20px;overflow:hidden;opacity:0;transform:translateY(24px) scale(.97);pointer-events:none;transition:opacity .35s ease,transform .35s cubic-bezier(.34,1.3,.64,1);font-family:Inter,system-ui,-apple-system,sans-serif}',
      '.mva-panel.mva-show{opacity:1;transform:none;pointer-events:auto}',
      '.mva-panel.mva-dock{top:0;bottom:0;right:0;height:100vh;width:400px;border-radius:0;border-left:1px solid var(--mva-border)}',
      // Glass surfaces (light + dark aware)
      '.mva-glass{background:var(--mva-bg);backdrop-filter:blur(22px);-webkit-backdrop-filter:blur(22px);border:1px solid var(--mva-border);box-shadow:0 24px 70px rgba(0,0,0,.32)}',
      '.mva-light{--mva-bg:rgba(255,255,255,0.86);--mva-border:rgba(124,92,252,0.18);--mva-text:#1A1033;--mva-text2:#5B4F8A;--mva-aiBubble:rgba(124,92,252,0.06);--mva-aiBorder:rgba(124,92,252,0.14);--mva-chip:rgba(124,92,252,0.07);--mva-input:rgba(124,92,252,0.05)}',
      '.mva-darkv{--mva-bg:rgba(18,18,34,0.82);--mva-border:rgba(124,92,252,0.22);--mva-text:#e8e6f5;--mva-text2:rgba(255,255,255,0.6);--mva-aiBubble:rgba(255,255,255,0.04);--mva-aiBorder:rgba(255,255,255,0.08);--mva-chip:rgba(124,92,252,0.14);--mva-input:rgba(255,255,255,0.05)}',
      // Header
      '.mva-head{flex-shrink:0;padding:12px 12px 11px;display:flex;align-items:center;gap:8px;border-bottom:1px solid var(--mva-border);background:linear-gradient(135deg,rgba(124,92,252,0.10),rgba(217,70,168,0.05))}',
      '.mva-avatar{width:36px;height:36px;border-radius:11px;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:18px;color:#fff;background:linear-gradient(135deg,var(--mva-accent),' + BRAND2 + ');box-shadow:0 4px 12px rgba(124,92,252,.4)}',
      '.mva-titlewrap{flex:1;min-width:0}',
      '.mva-title{display:flex;align-items:center;gap:6px;min-width:0;line-height:1.25}',
      '.mva-titletext{font-weight:800;font-size:14px;color:var(--mva-text);font-family:var(--cc-serif,inherit);letter-spacing:.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.mva-model{font-size:9px;font-weight:800;letter-spacing:.04em;color:var(--mva-accent);background:var(--mva-chip);border:1px solid var(--mva-border);padding:1px 6px;border-radius:999px;text-transform:uppercase;white-space:nowrap;flex-shrink:0}',
      '.mva-ctx{display:flex;align-items:center;gap:6px;margin-top:3px;font-size:11px;color:var(--mva-text2);white-space:nowrap;min-width:0}',
      '.mva-ctx .mva-ctxtext{overflow:hidden;text-overflow:ellipsis;min-width:0}',
      '.mva-ctx .mva-dot{width:6px;height:6px;border-radius:50%;background:var(--mva-accent);box-shadow:0 0 0 3px rgba(124,92,252,.18);flex-shrink:0;animation:mvaBlink 2s infinite}',
      '@keyframes mvaBlink{0%,100%{opacity:1}50%{opacity:.4}}',
      '.mva-iconbtn{background:transparent;border:none;color:var(--mva-text2);cursor:pointer;font-size:13.5px;width:26px;height:26px;border-radius:8px;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:background .15s,color .15s}',
      '.mva-iconbtn:hover{background:var(--mva-chip);color:var(--mva-text)}',
      // Quick-action toolbar
      '.mva-qbar{flex-shrink:0;display:flex;flex-wrap:wrap;gap:7px;padding:10px 12px;border-bottom:1px solid var(--mva-border)}',
      '.mva-qbtn{display:flex;align-items:center;gap:5px;background:var(--mva-chip);border:1px solid var(--mva-border);color:var(--mva-text);font-size:11.5px;font-weight:600;padding:6px 11px;border-radius:999px;cursor:pointer;white-space:nowrap;transition:all .15s}',
      '.mva-qbtn:hover{border-color:var(--mva-accent);transform:translateY(-1px)}',
      // Messages
      '.mva-msgs{flex:1 1 auto;min-height:0;overflow-y:auto;padding:18px 16px;display:flex;flex-direction:column;gap:16px;scroll-behavior:smooth}',
      '.mva-msgs::-webkit-scrollbar{width:7px}.mva-msgs::-webkit-scrollbar-thumb{background:linear-gradient(' + BRAND + ',' + BRAND2 + ');border-radius:4px}.mva-msgs::-webkit-scrollbar-track{background:transparent}',
      '.mva-row{display:flex;flex-direction:column;gap:8px;max-width:92%;animation:mvaFade .35s ease}',
      '.mva-row.user{align-items:flex-end;margin-left:auto}',
      '@keyframes mvaFade{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}',
      '.mva-bubble{padding:12px 15px;font-size:13.5px;line-height:1.6;word-break:break-word;border-radius:16px}',
      '.mva-row.user .mva-bubble{background:linear-gradient(135deg,' + BRAND + ',' + BRAND2 + ');color:#fff;border-radius:16px 16px 4px 16px;box-shadow:0 4px 14px rgba(124,92,252,.32)}',
      '.mva-row.ai .mva-bubble{background:var(--mva-aiBubble);border:1px solid var(--mva-aiBorder);color:var(--mva-text);border-radius:16px 16px 16px 4px}',
      '.mva-bubble .mva-p{margin:0 0 9px}.mva-bubble .mva-p:last-child{margin-bottom:0}',
      '.mva-bubble .mva-h{font-weight:800;margin:6px 0 6px;color:var(--mva-text);font-family:var(--cc-serif,inherit)}.mva-h3{font-size:15px}.mva-h4{font-size:14px}.mva-h5,.mva-h6{font-size:13px}',
      '.mva-ul,.mva-ol{margin:4px 0 9px;padding-left:20px}.mva-ul li,.mva-ol li{margin:3px 0}',
      '.mva-code{background:var(--mva-chip);padding:1px 6px;border-radius:5px;font-family:var(--cc-mono,monospace);font-size:12px}',
      '.mva-link{color:var(--mva-accent);font-weight:600}',
      '.mva-table-wrap{overflow-x:auto;margin:6px 0 10px;border:1px solid var(--mva-border);border-radius:10px}',
      '.mva-table{border-collapse:collapse;width:100%;font-size:12.5px}',
      '.mva-table th{background:var(--mva-chip);color:var(--mva-text);text-align:left;padding:8px 11px;font-weight:700;border-bottom:1px solid var(--mva-border)}',
      '.mva-table td{padding:7px 11px;border-bottom:1px solid var(--mva-border);color:var(--mva-text)}',
      '.mva-table tr:last-child td{border-bottom:none}',
      // AI message action toolbar
      '.mva-actions{display:flex;flex-wrap:wrap;gap:4px;margin-top:2px}',
      '.mva-act{display:flex;align-items:center;gap:4px;background:transparent;border:1px solid var(--mva-border);color:var(--mva-text2);font-size:10.5px;font-weight:600;padding:4px 9px;border-radius:8px;cursor:pointer;transition:all .15s}',
      '.mva-act:hover{color:var(--mva-text);border-color:var(--mva-accent);background:var(--mva-chip);transform:translateY(-1px)}',
      '.mva-act.ok{color:#10b981;border-color:#10b981}',
      // Insight + suggestion chips
      '.mva-ins{display:flex;gap:8px;align-items:flex-start;background:linear-gradient(135deg,rgba(245,158,11,.12),rgba(236,72,153,.07));border-left:3px solid #f59e0b;padding:8px 12px;border-radius:8px;font-size:12px;line-height:1.5;color:var(--mva-text)}',
      '.mva-sugs{display:flex;flex-wrap:wrap;gap:6px}',
      '.mva-sug{background:var(--mva-chip);border:1px solid var(--mva-border);color:var(--mva-text);font-size:11.5px;font-weight:600;padding:6px 11px;border-radius:999px;cursor:pointer;transition:all .15s}',
      '.mva-sug:hover{border-color:var(--mva-accent);transform:translateY(-1px)}',
      '.mva-rec{display:flex;gap:8px;align-items:flex-start;background:linear-gradient(135deg,rgba(16,185,129,.16),rgba(124,92,252,.08));border:1px solid rgba(16,185,129,.32);border-left:3px solid #10b981;padding:10px 13px;border-radius:10px;margin:2px 0 10px;font-size:13px;line-height:1.55;color:var(--mva-text)}',
      '.mva-rec .mva-recIcon{flex-shrink:0;font-size:14px;line-height:1.4}',
      '.mva-quote{border-left:3px solid var(--mva-accent);background:var(--mva-chip);padding:8px 13px;border-radius:0 8px 8px 0;margin:2px 0 10px;color:var(--mva-text2);font-size:12.5px;line-height:1.55}',
      '.mva-bubble .mva-ul li::marker{color:var(--mva-accent)}',
      '.mva-bubble .mva-ol li::marker{color:var(--mva-accent);font-weight:700}',
      // Typing
      '.mva-typing{display:flex;gap:5px;align-items:center;padding:11px 15px;background:var(--mva-aiBubble);border:1px solid var(--mva-aiBorder);border-radius:16px 16px 16px 4px;width:fit-content}',
      '.mva-typing i{width:8px;height:8px;border-radius:50%;background:var(--mva-accent);display:inline-block;animation:mvaDot 1.2s infinite}',
      '.mva-typing i:nth-child(2){animation-delay:.18s}.mva-typing i:nth-child(3){animation-delay:.36s}',
      '@keyframes mvaDot{0%,70%,100%{opacity:.25;transform:translateY(0)}35%{opacity:1;transform:translateY(-5px)}}',
      // Empty state
      '.mva-empty{text-align:center;padding:26px 14px;color:var(--mva-text2)}',
      '.mva-empty .mva-eIcon{font-size:40px;margin-bottom:10px}',
      '.mva-empty .mva-eTitle{font-weight:800;font-size:16px;color:var(--mva-text);margin-bottom:6px;font-family:var(--cc-serif,inherit)}',
      '.mva-empty .mva-eSub{font-size:12.5px;line-height:1.55;max-width:300px;margin:0 auto}',
      // Suggested prompts row
      '.mva-promptrow{flex-shrink:0;display:flex;flex-wrap:wrap;gap:7px;padding:9px 12px 4px}',
      // Composer
      '.mva-composer{flex-shrink:0;padding:10px 12px 12px;border-top:1px solid var(--mva-border)}',
      '.mva-inrow{display:flex;gap:8px;align-items:flex-end;background:var(--mva-input);border:1px solid var(--mva-border);border-radius:14px;padding:6px 6px 6px 12px;transition:border-color .15s}',
      '.mva-inrow:focus-within{border-color:var(--mva-accent)}',
      '.mva-input{flex:1;resize:none;border:none;background:transparent;color:var(--mva-text);font-family:inherit;font-size:13.5px;line-height:1.5;max-height:130px;min-height:24px;padding:5px 0;outline:none}',
      '.mva-input::placeholder{color:var(--mva-text2)}',
      '.mva-mic{background:transparent;border:none;color:var(--mva-text2);cursor:pointer;font-size:17px;width:34px;height:34px;border-radius:10px;flex-shrink:0;transition:all .15s}',
      '.mva-mic:hover{background:var(--mva-chip);color:var(--mva-text)}',
      '.mva-mic.rec{color:#ef4444;animation:mvaRec 1s infinite}',
      '@keyframes mvaRec{0%,100%{opacity:1}50%{opacity:.4}}',
      '.mva-send{flex-shrink:0;width:38px;height:38px;border-radius:11px;border:none;cursor:pointer;color:#fff;font-size:16px;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,' + BRAND + ',' + BRAND2 + ');box-shadow:0 4px 12px rgba(124,92,252,.35);transition:transform .15s}',
      '.mva-send:hover{transform:scale(1.07)}.mva-send:active{transform:scale(.92)}.mva-send:disabled{opacity:.5;cursor:default;transform:none}',
      '.mva-foot{text-align:center;font-size:9.5px;color:var(--mva-text2);margin-top:7px;opacity:.8}',
      // Dedicated-view container reuse
      '.mva-embed{display:flex;flex-direction:column;height:100%;border-radius:inherit;overflow:hidden}',
      // Settings popover
      '.mva-settings{position:absolute;top:54px;right:12px;width:230px;z-index:5;border-radius:14px;padding:12px;font-size:12.5px;color:var(--mva-text)}',
      '.mva-setrow{display:flex;align-items:center;justify-content:space-between;padding:7px 0;gap:10px}',
      '.mva-toggle{position:relative;width:38px;height:22px;border-radius:999px;background:var(--mva-border);cursor:pointer;transition:background .2s;flex-shrink:0}',
      '.mva-toggle.on{background:var(--mva-accent)}',
      '.mva-toggle:after{content:"";position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:#fff;transition:transform .2s}',
      '.mva-toggle.on:after{transform:translateX(16px)}',
      '.mva-clearbtn{width:100%;margin-top:9px;background:var(--mva-chip);border:1px solid var(--mva-border);color:var(--mva-text);font-size:12px;font-weight:700;padding:8px;border-radius:9px;cursor:pointer;transition:all .15s}',
      '.mva-clearbtn:hover{border-color:#ef4444;color:#ef4444}',
      '@media(max-width:520px){.mva-panel{right:8px;left:8px;width:auto;bottom:78px;top:auto;height:auto;max-height:calc(100vh - 92px)}.mva-panel.mva-dock{left:0;right:0;width:auto;height:100vh;max-height:100vh}.mva-qbtn,.mva-sug{font-size:11px}.mva-qbar,.mva-promptrow{gap:6px}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  // ---------------------------------------------------------------------------
  // Surfaces — a surface is one rendering of the conversation. Both the
  // floating panel and the dedicated view register here so they stay in sync.
  // ---------------------------------------------------------------------------
  var surfaces = [];
  function registerSurface(sfc) { surfaces.push(sfc); renderInto(sfc); refreshContext(); }

  function themeClass() { return isDark() ? 'mva-darkv' : 'mva-light'; }

  function applyAccent(node, accent) { node.style.setProperty('--mva-accent', accent); }

  // Build the inner chrome (header/qbar/msgs/prompts/composer) into a host node.
  function buildChrome(host, opts) {
    opts = opts || {};
    host.classList.add(themeClass());
    var floating = !!opts.floating;
    host.innerHTML = '';

    // Header
    var head = el('div', null); head.className = 'mva-head';
    var avatar = el('div', null, '🤖'); avatar.className = 'mva-avatar';
    var tw = el('div', null); tw.className = 'mva-titlewrap';
    var title = el('div', null); title.className = 'mva-title';
    title.innerHTML = '<span class="mva-titletext">MetricVault Assistant</span><span class="mva-model">' + MODEL_LABEL + '</span>';
    var ctx = el('div', null); ctx.className = 'mva-ctx';
    ctx.innerHTML = '<span class="mva-dot"></span><span class="mva-ctxtext">Ready to help</span>';
    tw.appendChild(title); tw.appendChild(ctx);
    head.appendChild(avatar); head.appendChild(tw);

    // Header buttons — kept minimal so the title never gets crowded.
    // Clear + Dock live inside the Settings popover.
    var btnSettings = el('button', null, '\u2699'); btnSettings.className = 'mva-iconbtn'; btnSettings.title = 'Settings';
    head.appendChild(btnSettings);
    if (floating) {
      var btnExpand = el('button', null, '\u2197'); btnExpand.className = 'mva-iconbtn'; btnExpand.title = 'Open full view';
      var btnClose = el('button', null, '\u2715'); btnClose.className = 'mva-iconbtn'; btnClose.title = 'Close';
      head.appendChild(btnExpand); head.appendChild(btnClose);
      btnExpand.addEventListener('click', function () { closePanel(); openDedicated(); });
      btnClose.addEventListener('click', closePanel);
    }
    host.appendChild(head);

    // Settings popover
    var settingsPop = el('div', null); settingsPop.className = 'mva-settings mva-glass ' + themeClass(); settingsPop.style.display = 'none';
    settingsPop.innerHTML =
      '<div style="font-weight:800;margin-bottom:4px">Assistant settings</div>' +
      '<div class="mva-setrow"><span>Press Enter to send</span><div class="mva-toggle' + (settings.enterToSend ? ' on' : '') + '" data-set="enterToSend"></div></div>' +
      '<div class="mva-setrow"><span>Voice input</span><div class="mva-toggle' + (settings.voice ? ' on' : '') + '" data-set="voice"></div></div>' +
      (floating ? '<div class="mva-setrow"><span>Dock to side</span><div class="mva-toggle' + (state.docked ? ' on' : '') + '" data-act="dock"></div></div>' : '') +
      '<div class="mva-setrow" style="border-top:1px solid var(--mva-border);margin-top:4px;padding-top:9px"><span>Model</span><span style="color:var(--mva-accent);font-weight:700">' + MODEL_LABEL + '</span></div>' +
      '<button type="button" class="mva-clearbtn">\u2716 Clear conversation</button>' +
      '<div style="font-size:10.5px;color:var(--mva-text2);margin-top:8px;line-height:1.45">Replies are AI-generated. Verify figures against tools showing a green LIVE DATA badge.</div>';
    head.style.position = 'relative';
    host.appendChild(settingsPop);
    btnSettings.addEventListener('click', function (e) {
      e.stopPropagation();
      settingsPop.style.display = settingsPop.style.display === 'none' ? 'block' : 'none';
    });
    settingsPop.addEventListener('click', function (e) {
      var clr = e.target.closest('.mva-clearbtn');
      if (clr) { state.history = []; persistHistory(); surfaces.forEach(renderInto); settingsPop.style.display = 'none'; return; }
      var t = e.target.closest('.mva-toggle'); if (!t) return;
      if (t.getAttribute('data-act') === 'dock') { toggleDock(); t.classList.toggle('on', state.docked); return; }
      var key = t.getAttribute('data-set');
      settings[key] = !settings[key]; t.classList.toggle('on', settings[key]); persistSettings();
    });
    document.addEventListener('click', function (e) {
      if (settingsPop.style.display === 'block' && !settingsPop.contains(e.target) && e.target !== btnSettings) settingsPop.style.display = 'none';
    });

    // Quick-action toolbar
    var qbar = el('div', null); qbar.className = 'mva-qbar';
    QUICK_ACTIONS.forEach(function (qa) {
      var b = el('button', null, '<span>' + qa.icon + '</span><span>' + esc(qa.label) + '</span>'); b.className = 'mva-qbtn';
      b.addEventListener('click', function () { send(qa.build(getContext())); });
      qbar.appendChild(b);
    });
    host.appendChild(qbar);

    // Messages
    var msgs = el('div', null); msgs.className = 'mva-msgs';
    host.appendChild(msgs);

    // Suggested prompts row
    var prow = el('div', null); prow.className = 'mva-promptrow';
    host.appendChild(prow);

    // Composer
    var composer = el('div', null); composer.className = 'mva-composer';
    var inrow = el('div', null); inrow.className = 'mva-inrow';
    var ta = el('textarea', null); ta.className = 'mva-input'; ta.rows = 1;
    ta.placeholder = 'Ask anything about your SEO, content, or competitors…';
    var mic = el('button', null, '🎤'); mic.className = 'mva-mic'; mic.title = 'Voice input';
    var sendB = el('button', null, '➤'); sendB.className = 'mva-send'; sendB.title = 'Send';
    inrow.appendChild(ta); inrow.appendChild(mic); inrow.appendChild(sendB);
    composer.appendChild(inrow);
    var foot = el('div', null, 'MetricVault Assistant · ' + MODEL_LABEL + ' · AI-generated, verify key numbers');
    foot.className = 'mva-foot';
    composer.appendChild(foot);
    host.appendChild(composer);

    // Wire composer
    ta.addEventListener('input', function () { ta.style.height = 'auto'; ta.style.height = Math.min(130, ta.scrollHeight) + 'px'; });
    function doSend() { var v = ta.value; ta.value = ''; ta.style.height = 'auto'; if (v.trim()) send(v); }
    ta.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && settings.enterToSend) { e.preventDefault(); doSend(); }
      else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); doSend(); }
    });
    sendB.addEventListener('click', doSend);
    setupVoice(mic, ta);

    var sfc = {
      host: host, msgs: msgs, prow: prow, ctx: ctx, input: ta, send: sendB, mic: mic, floating: floating
    };
    return sfc;
  }

  // ---- Render the whole conversation into a surface ----
  function renderInto(sfc) {
    var msgs = sfc.msgs; if (!msgs) return;
    msgs.innerHTML = '';
    if (!state.history.length) {
      var c = getContext();
      var empty = el('div', null);
      empty.className = 'mva-empty';
      empty.innerHTML =
        '<div class="mva-eIcon">🤖</div>' +
        '<div class="mva-eTitle">Your senior SEO strategist</div>' +
        '<div class="mva-eSub">I can see you’re ' + (c.target ? 'analyzing <b>' + esc(c.target) + '</b> in ' : 'in ') + esc(c.label) + (c.score ? ' (<b>' + esc(c.score) + '</b>)' : '') + '. Ask me to explain this report, find gaps, draft content, or compare competitors — I’ll ground every answer in your live data.</div>';
      msgs.appendChild(empty);
    } else {
      state.history.forEach(function (m, idx) { msgs.appendChild(renderRow(m, idx)); });
    }
    renderPrompts(sfc);
    scrollDown(sfc);
  }

  function renderRow(m, idx) {
    var isUser = m.role === 'user';
    var row = el('div', null); row.className = 'mva-row ' + (isUser ? 'user' : 'ai');
    var bubble = el('div', null); bubble.className = 'mva-bubble';
    bubble.innerHTML = isUser ? esc(m.content).replace(/\n/g, '<br>') : renderMd(m.content);
    row.appendChild(bubble);

    if (!isUser) {
      // Insights
      if (Array.isArray(m.insights) && m.insights.length) {
        m.insights.forEach(function (ins) {
          var c = el('div', null, '<span style="flex-shrink:0">💡</span><span>' + esc(ins) + '</span>'); c.className = 'mva-ins';
          row.appendChild(c);
        });
      }
      // Suggestion chips (run a tool)
      if (Array.isArray(m.suggestions) && m.suggestions.length) {
        var sw = el('div', null); sw.className = 'mva-sugs';
        m.suggestions.slice(0, 4).forEach(function (s) {
          var b = el('button', null, '▶ ' + esc(s.label || 'Run')); b.className = 'mva-sug';
          b.title = 'Run ' + (s.tool || '') + (s.query ? ' · ' + s.query : '');
          b.addEventListener('click', function () { runSuggestion(s); });
          sw.appendChild(b);
        });
        row.appendChild(sw);
      }
      // Action toolbar
      var acts = el('div', null); acts.className = 'mva-actions';
      acts.appendChild(makeAct('📋', 'Copy', function (btn) { copyText(m.content, btn); }));
      acts.appendChild(makeAct('↻', 'Regenerate', function () { regenerate(idx); }));
      acts.appendChild(makeAct('📍', 'Insert into report', function (btn) { insertIntoReport(m.content, btn); }));
      acts.appendChild(makeAct('📓', 'Export as note', function (btn) { exportNote(m.content, btn); }));
      row.appendChild(acts);
    }
    return row;
  }
  function makeAct(icon, label, fn) {
    var b = el('button', null, '<span>' + icon + '</span><span>' + label + '</span>'); b.className = 'mva-act';
    b.addEventListener('click', function () { fn(b); });
    return b;
  }

  function renderPrompts(sfc) {
    if (!sfc.prow) return;
    // Suggested prompts shine before the chat starts; once the user is chatting,
    // hide them so the conversation gets the vertical space (no cramped overlap).
    if (state.history.length) { sfc.prow.style.display = 'none'; sfc.prow.innerHTML = ''; return; }
    sfc.prow.style.display = 'flex';
    sfc.prow.innerHTML = '';
    var c = getContext();
    suggestionsFor(c).forEach(function (p) {
      var b = el('button', null, esc(p)); b.className = 'mva-sug';
      b.addEventListener('click', function () { send(p); });
      sfc.prow.appendChild(b);
    });
  }

  function scrollDown(sfc) {
    if (!sfc.msgs) return;
    requestAnimationFrame(function () { sfc.msgs.scrollTop = sfc.msgs.scrollHeight; });
  }

  function refreshContext() {
    var c = getContext();
    surfaces.forEach(function (sfc) {
      if (sfc.ctx) {
        var t = sfc.ctx.querySelector('.mva-ctxtext');
        if (t) t.textContent = contextLine(c);
        sfc.ctx.style.setProperty('--mva-accent', c.accent);
      }
      if (sfc.host) applyAccent(sfc.host, c.accent);
      renderPrompts(sfc);
    });
    if (fab) fab.style.background = 'linear-gradient(135deg,' + c.accent + ',' + BRAND2 + ')';
  }

  // ---------------------------------------------------------------------------
  // Networking — the real backend
  // ---------------------------------------------------------------------------
  function showTyping() {
    surfaces.forEach(function (sfc) {
      if (!sfc.msgs) return;
      var t = el('div', null, '<i></i><i></i><i></i>'); t.className = 'mva-typing'; t.setAttribute('data-typing', '1');
      sfc.msgs.appendChild(t); scrollDown(sfc);
    });
  }
  function hideTyping() {
    surfaces.forEach(function (sfc) {
      if (!sfc.msgs) return;
      var t = sfc.msgs.querySelector('[data-typing]'); if (t) t.remove();
    });
  }

  function send(text) {
    var t = String(text || '').trim();
    if (!t || state.busy) return;
    state.history.push({ role: 'user', content: t });
    persistHistory();
    surfaces.forEach(renderInto);
    callBackend();
  }

  function regenerate(aiIndex) {
    if (state.busy) return;
    var hist = state.history.slice(0, aiIndex);
    if (!hist.length || hist[hist.length - 1].role !== 'user') return;
    state.history = hist;
    persistHistory();
    surfaces.forEach(renderInto);
    callBackend();
  }

  function callBackend() {
    state.busy = true;
    showTyping();
    var c = getContext();
    var report = extractReportData();
    fetch('/api/analyst', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_email: userEmail(),
        messages: state.history.map(function (m) { return { role: m.role, content: m.content }; }),
        context: { target: c.target, currentSection: c.label, score: c.score || report.score, reportSnapshot: report.snapshot, recentTools: recentTools() }
      })
    }).then(function (res) {
      return res.json().then(function (data) { return { res: res, data: data }; });
    }).then(function (r) {
      hideTyping(); state.busy = false;
      var data = r.data || {};
      if (r.res.status === 429 && data.code === 'quota_exceeded') {
        try { var pill = document.querySelector('[data-mv-quota]'); if (pill) pill.click(); } catch (e) {}
        pushAI(data.error || 'You’ve reached your monthly AI quota. Upgrade or top up credits to keep chatting.', [], []);
        return;
      }
      if (data.error) { pushAI('Something went wrong: ' + data.error + '. Try again or rephrase.', [], []); return; }
      pushAI(data.reply || '(empty reply)', data.suggestions || [], data.insights || []);
    }).catch(function (e) {
      hideTyping(); state.busy = false;
      pushAI('Network error: ' + (e && e.message ? e.message : 'unknown') + '. Please try again.', [], []);
    });
  }

  function pushAI(reply, suggestions, insights) {
    state.history.push({ role: 'assistant', content: reply, suggestions: suggestions || [], insights: insights || [] });
    persistHistory();
    surfaces.forEach(renderInto);
  }

  // ---------------------------------------------------------------------------
  // Per-message actions
  // ---------------------------------------------------------------------------
  function copyText(text, btn) {
    var done = function () { flash(btn, '✓', 'Copied'); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { legacyCopy(text); done(); });
      else { legacyCopy(text); done(); }
    } catch (e) { legacyCopy(text); done(); }
  }
  function legacyCopy(text) {
    var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} ta.remove();
  }
  function flash(btn, icon, label) {
    if (!btn) return;
    var prev = btn.innerHTML;
    btn.classList.add('ok'); btn.innerHTML = '<span>' + icon + '</span><span>' + label + '</span>';
    setTimeout(function () { btn.classList.remove('ok'); btn.innerHTML = prev; }, 1600);
  }

  // Insert the AI answer into the visible tool report — as an honestly-labelled
  // AI note card appended to the active section's result area. Persists in DOM.
  function insertIntoReport(text, btn) {
    var sec = activeSection();
    if (!sec) { flash(btn, '⚠', 'No report open'); return; }
    var host = sec.querySelector('[id$="Results"], [id$="results"], .results, [id$="Content"]') || sec;
    var card = el('div', null);
    card.className = 'mv-assistant-note';
    card.style.cssText = 'margin:16px 0;padding:0;border-radius:14px;overflow:hidden;border:1px solid rgba(196,154,60,0.45);background:rgba(196,154,60,0.06);animation:mvaFade .35s ease';
    var when = new Date().toLocaleString();
    card.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;padding:9px 14px;background:rgba(196,154,60,0.14);border-bottom:1px solid rgba(196,154,60,0.35)">' +
        '<span style="font-size:14px">✦</span>' +
        '<span style="font-size:11.5px;font-weight:800;letter-spacing:.03em;color:#b8860b">AI NOTE FROM METRICVAULT ASSISTANT — NOT LIVE DATA</span>' +
        '<span style="margin-left:auto;font-size:10.5px;color:#9a7416">' + esc(when) + '</span>' +
        '<button type="button" class="mv-note-x" title="Remove note" style="background:none;border:none;color:#9a7416;cursor:pointer;font-size:15px;line-height:1">✕</button>' +
      '</div>' +
      '<div class="mv-note-body" style="padding:13px 16px;font-size:13.5px;line-height:1.6;color:var(--text)"></div>';
    card.querySelector('.mv-note-body').innerHTML = renderMd(text);
    card.querySelector('.mv-note-x').addEventListener('click', function () { card.remove(); });
    if (host === sec) host.appendChild(card);
    else host.insertBefore(card, host.firstChild);
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    flash(btn, '✓', 'Inserted');
  }

  // Export as note — persist to localStorage AND download a Markdown file.
  function exportNote(text, btn) {
    var c = getContext();
    var note = { title: c.label + (c.target ? ' — ' + c.target : ''), content: text, at: Date.now(), tool: c.id, target: c.target };
    try {
      var notes = JSON.parse(localStorage.getItem(NOTES_KEY) || '[]');
      notes.unshift(note); localStorage.setItem(NOTES_KEY, JSON.stringify(notes.slice(0, 200)));
    } catch (e) {}
    try {
      var md = '# MetricVault Assistant Note\n\n' +
        '- **Context:** ' + note.title + '\n' +
        '- **Saved:** ' + new Date(note.at).toLocaleString() + '\n' +
        '- **Source:** AI-generated (' + MODEL_LABEL + ') — verify key numbers\n\n---\n\n' + text + '\n';
      var blob = new Blob([md], { type: 'text/markdown' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'metricvault-note-' + new Date(note.at).toISOString().slice(0, 10) + '.md';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    } catch (e) {}
    flash(btn, '✓', 'Saved');
  }

  // ---------------------------------------------------------------------------
  // Suggestion click -> jump to the right tool + run it (reuses legacy maps)
  // ---------------------------------------------------------------------------
  var TOOL_SECTION = {
    domain_overview: 'domain-overview', keyword_overview: 'keyword-overview', keyword_magic: 'keyword-magic',
    keyword_gap: 'keyword-gap', site_audit: 'site-audit', traffic_intel: 'traffic-intel', backlink_profile: 'backlink-profile',
    ai_visibility: 'ai-visibility', brand_monitor: 'brand-monitor', competitor_battle: 'competitor-battle',
    audience_overlap: 'audience-overlap', content_optimizer: 'content-optimizer', content_repurpose: 'content-repurpose',
    seo_brief: 'seo-brief-generator', topic_research: 'topic-research', position_tracker: 'position-tracker',
    serp_features: 'serp-features', advertising_research: 'advertising', ppc_research: 'ppc-research',
    pla_research: 'pla-research', ad_clarity: 'ad-clarity', local_seo: 'local-seo', organic_research: 'organic-research',
    top_pages: 'top-pages', link_prospector: 'link-prospector', social_analytics: 'social-analytics',
    media_monitoring: 'media-monitoring', influencer_analysis: 'influencer-analysis', perception: 'perception',
    narrative_driver: 'narrative-driver', press_pitch: 'press-pitch', ad_launch: 'ad-launch',
    ai_competitor_research: 'ai-competitor-research', brand_performance: 'brand-performance', meta_generator: 'meta-generator'
  };
  var TOOL_INPUT = {
    domain_overview: 'domOverviewInput', keyword_overview: 'kwOverviewInput', keyword_magic: 'kwMagicInput',
    keyword_gap: 'kwGapInput', site_audit: 'siteAuditInput', traffic_intel: 'trafficInput',
    backlink_profile: 'blProfileInput', ai_visibility: 'aiVisInput', brand_monitor: 'brandMonitorInput',
    competitor_battle: 'battleBrand1', audience_overlap: 'audienceOverlapInput', content_optimizer: 'contentOptInput',
    content_repurpose: 'contentRepInput', seo_brief: 'seoBriefGenInput', topic_research: 'topicInput',
    position_tracker: 'positionTrackerInput', serp_features: 'serpFeaturesInput', advertising_research: 'adResearchInput',
    ppc_research: 'ppcInput', pla_research: 'plaResearchInput', ad_clarity: 'adClarityInput',
    local_seo: 'localSeoInput', organic_research: 'organicResearchInput', top_pages: 'topPagesInput',
    link_prospector: 'linkProspectorInput', social_analytics: 'socialAnalyticsInput', media_monitoring: 'mediaMonitorInput',
    influencer_analysis: 'influencerInput', perception: 'perceptionInput', narrative_driver: 'narrativeInput',
    press_pitch: 'pressPitchInput', ad_launch: 'adLaunchInput', ai_competitor_research: 'aiCompetitorInput',
    brand_performance: 'brandPerfInput', meta_generator: 'metaGenInput', outline: 'outlineInput'
  };
  var TOOL_BTN = {
    domain_overview: 'domOverviewBtn', keyword_overview: 'kwOverviewBtn', traffic_intel: 'trafficBtn',
    backlink_profile: 'blProfileBtn', ai_visibility: 'aiVisBtn', competitor_battle: 'battleBtn',
    topic_research: 'topicBtn', ppc_research: 'ppcBtn', narrative_driver: 'narrativeBtn',
    audience_overlap: 'audienceOverlapBtn', content_optimizer: 'contentOptBtn', content_repurpose: 'contentRepBtn',
    social_analytics: 'socialAnalyticsBtn', ad_clarity: 'adClarityBtn', pla_research: 'plaResearchBtn',
    press_pitch: 'pressPitchBtn', ad_launch: 'adLaunchBtn', ai_competitor_research: 'aiCompetitorBtn',
    brand_performance: 'brandPerfBtn', seo_brief: 'seoBriefGenBtn', influencer_analysis: 'influencerBtn',
    media_monitoring: 'mediaMonitorBtn', meta_generator: 'metaGenBtn', perception: 'perceptionBtn',
    advertising_research: 'adResearchBtn', outline: 'outlineBtn'
  };
  function runSuggestion(s) {
    var section = TOOL_SECTION[s.tool];
    if (!section) { send('Open the ' + s.tool + ' tool for ' + (s.query || '')); return; }
    var nav = document.querySelector('[data-section="' + section + '"]');
    if (nav) nav.click();
    closePanel();
    setTimeout(function () {
      var inputId = TOOL_INPUT[s.tool];
      if (inputId) {
        var inp = document.getElementById(inputId);
        if (inp && s.query) { inp.value = s.query; inp.dispatchEvent(new Event('input', { bubbles: true })); }
      }
      var btnId = TOOL_BTN[s.tool];
      if (btnId) { var b = document.getElementById(btnId); if (b) b.click(); }
    }, 200);
  }

  // ---------------------------------------------------------------------------
  // Voice input (Web Speech API)
  // ---------------------------------------------------------------------------
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function setupVoice(mic, ta) {
    if (!SR) { mic.style.display = 'none'; return; }
    var rec = null, recording = false;
    mic.addEventListener('click', function () {
      if (!settings.voice) { return; }
      if (recording) { try { rec.stop(); } catch (e) {} return; }
      try {
        rec = new SR(); rec.lang = 'en-US'; rec.interimResults = true; rec.continuous = false;
        var base = ta.value;
        rec.onstart = function () { recording = true; mic.classList.add('rec'); };
        rec.onresult = function (ev) {
          var txt = '';
          for (var i = 0; i < ev.results.length; i++) txt += ev.results[i][0].transcript;
          ta.value = (base ? base + ' ' : '') + txt;
          ta.dispatchEvent(new Event('input', { bubbles: true }));
        };
        rec.onerror = function () { recording = false; mic.classList.remove('rec'); };
        rec.onend = function () { recording = false; mic.classList.remove('rec'); ta.focus(); };
        rec.start();
      } catch (e) { recording = false; mic.classList.remove('rec'); }
    });
  }

  // ---------------------------------------------------------------------------
  // Floating panel + launcher
  // ---------------------------------------------------------------------------
  var fab = null, panel = null, floatingSfc = null;
  function buildFloating() {
    fab = el('button', null, '<span class="mva-ping"></span>🤖'); fab.className = 'mva-fab'; fab.title = 'MetricVault Assistant (Ctrl/⌘ + /)';
    fab.addEventListener('click', function () { state.open ? closePanel() : openPanel(); });
    document.body.appendChild(fab);

    panel = el('div', null); panel.className = 'mva-panel mva-glass';
    document.body.appendChild(panel);
    floatingSfc = buildChrome(panel, { floating: true });
    registerSurface(floatingSfc);

    if (localStorage.getItem(DOCK_KEY) === '1') { state.docked = true; panel.classList.add('mva-dock'); }
  }
  function openPanel() {
    state.open = true;
    panel.classList.add(themeClass());
    panel.classList.add('mva-show');
    refreshContext();
    renderInto(floatingSfc);
    setTimeout(function () { if (floatingSfc.input) floatingSfc.input.focus(); }, 80);
  }
  function closePanel() { state.open = false; if (panel) panel.classList.remove('mva-show'); }
  function toggleDock() {
    state.docked = !state.docked;
    panel.classList.toggle('mva-dock', state.docked);
    try { localStorage.setItem(DOCK_KEY, state.docked ? '1' : '0'); } catch (e) {}
  }

  // ---------------------------------------------------------------------------
  // Dedicated view takeover (#analystChatCard inside #section-analyst-ai)
  // ---------------------------------------------------------------------------
  var dedicatedSfc = null;
  function takeOverDedicated() {
    var card = document.getElementById('analystChatCard');
    if (!card || card.getAttribute('data-mva') === '1') return;
    card.setAttribute('data-mva', '1');
    card.style.padding = '0';
    card.style.overflow = 'hidden';
    var embed = el('div', null); embed.className = 'mva-embed';
    card.innerHTML = '';
    card.appendChild(embed);
    dedicatedSfc = buildChrome(embed, { floating: false });
    if (dedicatedSfc.input) dedicatedSfc.input.id = 'analystInput';
    if (dedicatedSfc.send) { dedicatedSfc.send.id = 'analystSendBtn'; dedicatedSfc.send._mvWired = true; }
    registerSurface(dedicatedSfc);
    var legacyCtx = document.getElementById('analystContextCard');
    if (legacyCtx) legacyCtx.style.display = 'none';
  }
  function openDedicated() {
    var nav = document.querySelector('[data-section="analyst-ai"]');
    if (nav) nav.click();
    setTimeout(function () { takeOverDedicated(); if (dedicatedSfc && dedicatedSfc.input) dedicatedSfc.input.focus(); }, 120);
  }

  // ---------------------------------------------------------------------------
  // Global API + legacy overrides
  // ---------------------------------------------------------------------------
  function ask(question) {
    var q = String(question || '').trim();
    if (!q) return;
    var onDedicated = false;
    var sec = activeSection();
    if (sec && sec.id === 'section-analyst-ai') onDedicated = true;
    if (!onDedicated) { if (!state.open) openPanel(); }
    else { takeOverDedicated(); }
    setTimeout(function () { send(q); }, 60);
  }

  // ---------------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------------
  function killLegacy() {
    var copilot = document.getElementById('mvCopilotRoot');
    if (copilot) copilot.remove();
    var old = document.querySelector('.mv-chat-container');
    if (old) old.remove();
  }

  function watchContext() {
    document.querySelectorAll('.sidebar .nav-item[data-section], [data-section]').forEach(function (n) {
      n.addEventListener('click', function () { setTimeout(function () { refreshContext(); takeOverDedicated(); }, 220); });
    });
    var obs = new MutationObserver(function (muts) {
      var changed = false;
      for (var i = 0; i < muts.length; i++) {
        var t = muts[i].target;
        if (t.classList && t.classList.contains('section-view')) changed = true;
      }
      if (changed) { refreshContext(); takeOverDedicated(); }
    });
    document.querySelectorAll('.section-view').forEach(function (s) {
      obs.observe(s, { attributes: true, attributeFilter: ['style'] });
    });
    new MutationObserver(function () {
      surfaces.forEach(function (sfc) {
        if (sfc.host) { sfc.host.classList.remove('mva-light', 'mva-darkv'); sfc.host.classList.add(themeClass()); }
      });
      if (panel) { panel.classList.remove('mva-light', 'mva-darkv'); panel.classList.add(themeClass()); }
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    document.addEventListener('input', function (e) {
      if (e.target && e.target.tagName === 'INPUT') { clearTimeout(window.__mvaCtxT); window.__mvaCtxT = setTimeout(refreshContext, 400); }
    });
  }

  function boot() {
    injectStyles();
    killLegacy();
    buildFloating();
    takeOverDedicated();
    watchContext();

    document.addEventListener('keydown', function (e) {
      var isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || '');
      if ((isMac ? e.metaKey : e.ctrlKey) && e.key === '/') {
        var sec = activeSection();
        if (sec && sec.id === 'section-analyst-ai') return;
        e.preventDefault(); state.open ? closePanel() : openPanel();
      }
    });

    window.mvAskChatbot = ask;
    window.mvAskAnalyst = ask;
    window.mvCopilotOpen = openPanel;
    window.mvAnalystOpen = openDedicated;
    window.MVAssistant = { ask: ask, open: openPanel, openFull: openDedicated, send: send, clear: function () { state.history = []; persistHistory(); surfaces.forEach(renderInto); } };

    setTimeout(function () { killLegacy(); takeOverDedicated(); }, 600);
    setTimeout(function () { killLegacy(); takeOverDedicated(); }, 1800);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
