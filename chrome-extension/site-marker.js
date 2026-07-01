// MetricVault site-marker
// ---------------------------------------------------------------
// Runs on metricvaultai.com pages (per manifest.json content_scripts).
// Sets a marker the website JS can read so the dashboard knows the
// extension is installed and hides the "Install Chrome Extension"
// banner. document_start ensures we run before the dashboard's
// detection setTimeout fires.
// ---------------------------------------------------------------
(function(){
  try {
    document.documentElement.setAttribute('data-mv-extension', '1.0.1');
    // Also dispatch via a CustomEvent in case the page wants to react
    var fire = function(){
      try {
        document.dispatchEvent(new CustomEvent('mv-extension-detected', {
          detail: { version: '1.0.1' }
        }));
      } catch (e) {}
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fire);
    } else {
      fire();
    }
  } catch (e) {
    // never break the host page
  }
})();
