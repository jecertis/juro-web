// Flow v2 shared helpers (BL-MKT-133). API data is only ever written with textContent.
(function () {
  var API = (window.JURO_API_URL || 'http://localhost:3000') + '/api/v1';
  var KEY = 'juro_session';
  var F = (window.JuroFlow = {});
  F.api = API;
  F.session = function () { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
  F.setSession = function (t) { try { localStorage.setItem(KEY, t); } catch (e) {} };
  F.clearSession = function () { try { localStorage.removeItem(KEY); } catch (e) {} };
  F.call = function (method, path, body) {
    var h = { 'Content-Type': 'application/json' };
    var s = F.session();
    if (s) h.Authorization = 'Bearer ' + s;
    return fetch(API + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined, mode: 'cors', credentials: 'omit' })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, ok: r.ok, body: j }; }); });
  };
  F.money = function (minor, cur) {
    var v = minor / 100;
    return cur === 'USD'
      ? '$' + v.toLocaleString('en-US')
      : '₹' + v.toLocaleString('en-IN');
  };
  F.el = function (tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  F.isLocal = function () { return ['localhost', '127.0.0.1'].indexOf(location.hostname) !== -1; };
  F.apiRoot = function () { return (window.JURO_API_URL || 'http://localhost:3000'); };
  F.errors = {
    invalid_domain: 'That does not look like a domain. Enter something like example.com.',
    invalid_framework: 'Pick a DPDP or SOC 2 scan.',
    invalid_email: 'Enter a valid work email.',
    free_email_not_allowed: 'Use your work email. Free email providers (Gmail, Yahoo, Outlook and similar) are not accepted.',
    email_domain_mismatch: 'Your email must be on the domain you are scanning. This is how we confirm you can act on the result.',
    login_limit_reached: 'This domain already has 3 logins, the maximum. Ask a colleague who already has access to share the dashboard, or email help@jurocompliant.com.',
    not_scannable: 'We could not scan that domain. Check it is public and spelled correctly.',
    scanner_busy: 'The scanner is busy. Try again in a minute.',
    scan_blocked: 'The site blocked our scanner, so no result could be produced. Your free run was not used.',
    scan_failed: 'The scan failed. Your free run was not used. Please try again.',
    price_unavailable: 'That plan and currency combination is not available. Email help@jurocompliant.com.',
    already_subscribed: 'This domain already has an active subscription.',
    payment_required: 'This needs a subscription.',
    rescan_limit_reached: 'You have used all 10 re-scans for this period.'
  };
  // When logged in, the "Log in" nav links read "Dashboard".
  F.initNav = function () {
    if (!F.session()) return;
    var l = document.querySelectorAll('[data-account-link]');
    for (var i = 0; i < l.length; i++) l[i].textContent = 'Dashboard';
  };
  // Clickstream: cookieless, no ids, fire-and-forget. Never pass personal data in detail.
  F.trackPageview = function () {
    try {
      var q = new URLSearchParams(window.location.search);
      var p = { path: window.location.pathname, referrer: document.referrer || undefined, utm_source: q.get('utm_source') || undefined, utm_medium: q.get('utm_medium') || undefined, utm_campaign: q.get('utm_campaign') || undefined };
      fetch(F.apiRoot() + '/api/v1/pageview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p), keepalive: true, mode: 'cors', credentials: 'omit' }).catch(function () {});
    } catch (_) {}
  };
  F.trackEvent = function (name, detail) {
    try {
      var p = { event: name, path: window.location.pathname };
      if (detail != null) p.detail = JSON.stringify(detail);
      fetch(F.apiRoot() + '/api/v1/scan-event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p), keepalive: true, mode: 'cors', credentials: 'omit' }).catch(function () {});
    } catch (_) {}
  };
  F.trackPageview();
  F.initNav();
  F.err = function (code) { return F.errors[code] || 'Something went wrong. Please try again.'; };
})();
