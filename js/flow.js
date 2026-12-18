// Flow v2 shared helpers (BL-MKT-133). API data is only ever written with textContent.
(function () {
  var API = (window.JURO_API_URL || 'http://localhost:3000') + '/api/v1';
  var KEY = 'juro_session';
  // S11 (BL-MKT-133 security review): the 7-day bearer token lives in sessionStorage, not localStorage.
  // Trade-off: it is per tab and gone when the tab closes, so people log in again with a magic link in a
  // new tab or browser session. It shrinks the window for theft and stops it persisting on disk; it does
  // not stop script running on the page from reading it, so the enforced CSP on /account/ and /start/ is
  // the main control. A legacy localStorage copy is deleted on load.
  try { localStorage.removeItem(KEY); } catch (e) {}
  var F = (window.JuroFlow = {});
  F.api = API;
  F.session = function () { try { return sessionStorage.getItem(KEY); } catch (e) { return null; } };
  F.setSession = function (t) { try { sessionStorage.setItem(KEY, t); } catch (e) {} };
  F.clearSession = function () { try { sessionStorage.removeItem(KEY); } catch (e) {} };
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
  // Services sold by scoping call (shared by dashboard and pricing page).
  F.SERVICES = {
    soc2_type1: { fw: 'soc2', name: 'SOC 2 Type 1 audit', note: 'Delivered with an independent CPA firm' },
    dpdp_assessment: { fw: 'dpdp', name: 'DPDP compliance assessment', note: 'Full data landscape, gap report and fix plan' }
  };
  F.serviceFor = function (fw) { return fw === 'soc2' ? 'soc2_type1' : 'dpdp_assessment'; };
  F.serviceKeys = function (fw) {
    return Object.keys(F.SERVICES).sort(function (a, b) { return (F.SERVICES[a].fw === fw ? 0 : 1) - (F.SERVICES[b].fw === fw ? 0 : 1); });
  };
  F.serviceRows = function (fw, known) {
    var ul = F.el('ul', 'svc-rows');
    F.serviceKeys(fw).forEach(function (key, i) {
      var sv = F.SERVICES[key];
      var li = F.el('li', i === 0 && known ? 'lead' : null);
      var left = F.el('span', 'svc-name');
      left.appendChild(F.el('b', null, sv.name));
      left.appendChild(F.el('span', 'muted', sv.note + (i === 0 && known ? '. Matches your scan.' : '.')));
      li.appendChild(left);
      ul.appendChild(li);
    });
    return ul;
  };
  F.isLocal = function () { return ['localhost', '127.0.0.1'].indexOf(location.hostname) !== -1; };
  // Only https Razorpay hosts (or localhost when the site itself runs on localhost, for the demo provider).
  F.checkoutUrlOk = function (u) {
    if (typeof u !== 'string' || u.length > 2048) return false;
    var p; try { p = new URL(u); } catch (e) { return false; }
    if (p.username || p.password) return false;
    var h = p.hostname.toLowerCase();
    if (p.protocol === 'https:') return h === 'rzp.io' || h === 'razorpay.com' || /\.razorpay\.com$/.test(h);
    return F.isLocal() && p.protocol === 'http:' && (h === 'localhost' || h === '127.0.0.1');
  };
  // Strict address for mailto: links. No ? & # or whitespace can ride along.
  F.emailOk = function (v) { return typeof v === 'string' && v.length <= 254 && /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(v); };
  F.apiRoot = function () { return (window.JURO_API_URL || 'http://localhost:3000'); };
  F.errors = {
    invalid_domain: 'That does not look like a domain. Enter something like example.com.',
    invalid_framework: 'Pick a DPDP or SOC 2 scan.',
    invalid_email: 'Enter a valid work email.',
    free_email_not_allowed: 'Use your work email. Free email providers (Gmail, Yahoo, Outlook and similar) are not accepted.',
    email_domain_mismatch: 'Your email must be on the domain you are scanning. This is how we confirm you can act on the result.',
    login_limit_reached: 'This domain already has 3 logins, the maximum. Ask a colleague who already has access to the dashboard, or email help@jurocompliant.com.',
    too_many_requests: 'Too many requests. Wait a few minutes and try again.',
    network_error: 'Could not reach the server. Check your connection and try again.',
    not_scannable: 'We could not scan that domain. Check it is public and spelled correctly.',
    scanner_busy: 'The scanner is busy. Try again in a minute.',
    scan_blocked: 'The site blocked our scanner, so no result could be produced. Your free run was not used.',
    scan_failed: 'The scan failed. Your free run was not used. Please try again.',
    price_unavailable: 'That plan and currency combination is not available. Email help@jurocompliant.com.',
    already_subscribed: 'This domain already has an active subscription.',
    payment_required: 'This needs a subscription or a one-time report.',
    no_scan: 'Run a scan for this framework first, then buy the report for that scan.',
    already_purchased: 'You already bought the report for this scan.',
    checkout_in_progress: 'A checkout is already open for this domain. Finish it or wait a minute and try again.',
    recheck_used: 'The re-check included with your report has been used.',
    recheck_not_yet: 'Your re-check opens 30 days after payment.',
    not_logged_in: 'Your session ended. Log in again from a new link.',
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
