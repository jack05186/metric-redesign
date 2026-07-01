// ============================================================
// MetricVault Chrome Extension — Service worker
// ------------------------------------------------------------
// Minimal background worker. Clears stale cache entries on
// startup. Could be extended to fire alerts on Watchtower
// change notifications via periodic checks.
// ============================================================

chrome.runtime.onInstalled.addListener(() => {
  console.log('MetricVault extension installed');
});

// Periodic cache cleanup — every 6 hours
chrome.alarms?.create('mv-cache-cleanup', { periodInMinutes: 360 });
chrome.alarms?.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== 'mv-cache-cleanup') return;
  try {
    const all = await chrome.storage.local.get();
    const now = Date.now();
    const expired = {};
    const TTL = 6 * 60 * 60 * 1000; // 6h
    for (const [k, v] of Object.entries(all)) {
      if (k.startsWith('quickview:') && v && (now - v.savedAt) > TTL) expired[k] = null;
    }
    if (Object.keys(expired).length) {
      await chrome.storage.local.remove(Object.keys(expired));
    }
  } catch (e) { /* swallow */ }
});
