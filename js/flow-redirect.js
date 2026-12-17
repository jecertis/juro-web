// Scan entry points on /dpdp/ and /soc2/ send people into the /start/ flow
// (work email, then login). Registered in the capture phase so the old inline
// scanner never runs. BL-MKT-133 founder ruling 2026-12-11 round 2.
(function () {
  // Only these two literals can reach the URL; the attribute just selects one.
  var attr = document.currentScript && document.currentScript.getAttribute('data-type');
  var type = attr === 'soc2' ? 'soc2' : 'dpdp';
  var DOMAIN = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
  function go() {
    var el = document.getElementById('urlInput');
    var raw = (el && el.value || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
    var u = new URL('/start/', location.origin);
    u.searchParams.set('type', type);
    if (DOMAIN.test(raw)) u.searchParams.set('domain', raw.toLowerCase());
    location.assign(u.pathname + u.search);
  }
  // Flag is read at event time: config.js is deferred on the hubs.
  function on() { return window.JURO_FLOW_V2 === true; }
  document.addEventListener('click', function (e) {
    if (!on()) return;
    var t = e.target;
    if (t && t.closest && t.closest('#scanBtn')) { e.preventDefault(); e.stopImmediatePropagation(); go(); }
  }, true);
  document.addEventListener('keydown', function (e) {
    if (on() && e.key === 'Enter' && e.target && e.target.id === 'urlInput') { e.preventDefault(); e.stopImmediatePropagation(); go(); }
  }, true);
})();
