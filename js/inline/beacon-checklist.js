// First-party pageview beacon. No cookies, no localStorage — see privacy.html.
// Uses fetch + keepalive rather than navigator.sendBeacon: sendBeacon with
// application/json Blob doesn't perform the CORS preflight correctly in
// Chromium and silently drops. fetch handles the preflight and lets a
// failure surface via .catch (still swallowed — fire-and-forget).
(function beacon() {
  try {
    var base = (window.JURO_API_URL) || 'http://localhost:3000';
    var q = new URLSearchParams(window.location.search);
    var payload = {
      path: window.location.pathname,
      referrer: document.referrer || undefined,
      utm_source: q.get('utm_source') || undefined,
      utm_medium: q.get('utm_medium') || undefined,
      utm_campaign: q.get('utm_campaign') || undefined,
    };
    fetch(base + '/api/v1/pageview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
      mode: 'cors',
      credentials: 'omit',
    }).catch(function () { /* fire-and-forget */ });
  } catch (_) { /* never block the page */ }
})();
