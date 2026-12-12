  (function beacon() {
    try {
      var base = (window.JURO_API_URL) || 'http://localhost:3000';
      var payload = { path: window.location.pathname, referrer: document.referrer || undefined };
      fetch(base + '/api/v1/pageview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
        mode: 'cors',
        credentials: 'omit'
      }).catch(function () {});
    } catch (_) {}
  })();
