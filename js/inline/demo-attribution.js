  // Attribution: UTMs are appended to the cal.com destination so a booking that
  // originates from the demo video is distinguishable from outbound email.
  // Any utm_* already on THIS url (e.g. from a specific placement) wins, so the
  // same /demo path can be reused across placements without editing this file.
  (function () {
    var DEST = 'https://cal.com/jecertis.com/juro-compliance-demo-20-min';
    var DEFAULTS = { utm_source: 'demo-video', utm_medium: 'video', utm_campaign: 'bl-eng-113-demo' };

    // Allowlist: forward utm_* only. An earlier version forwarded EVERY incoming
    // param, which let anyone craft jurocompliant.com/demo?name=X&email=y@z --
    // cal.com honours those as booking prefill, so a link that looks like it came
    // from us would land on a real booking form with someone else's details in it.
    // Nothing needs the catch-all: reuse across placements is served by the
    // utm_* override below.
    var incoming = new URLSearchParams(window.location.search);
    var out = new URLSearchParams();
    Object.keys(DEFAULTS).forEach(function (k) {
      out.set(k, incoming.get(k) || DEFAULTS[k]);
    });
    incoming.forEach(function (v, k) {
      if (k.indexOf('utm_') === 0 && !out.has(k)) out.set(k, v);
    });

    var target = DEST + '?' + out.toString();
    document.getElementById('fallback').href = target;

    // Record the visit before leaving, so the video is measurable even when the
    // viewer does not complete a booking. Fire-and-forget; never blocks the hop.
    try {
      var base = (window.JURO_API_URL) || 'http://localhost:3000';
      fetch(base + '/api/v1/pageview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: window.location.pathname,
          referrer: document.referrer || undefined,
          utm_source: out.get('utm_source'),
          utm_medium: out.get('utm_medium'),
          utm_campaign: out.get('utm_campaign')
        }),
        keepalive: true, mode: 'cors', credentials: 'omit'
      }).catch(function () {});
    } catch (_) {}

    setTimeout(function () { window.location.replace(target); }, 250);
  })();
