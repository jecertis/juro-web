// Scan entry points on /dpdp/ and /soc2/ send people into the /start/ flow
// (work email, then login). Registered in the capture phase so the old inline
// scanner never runs. BL-MKT-133 founder ruling 2026-12-11 round 2.
(function () {
  var type = (document.currentScript && document.currentScript.getAttribute('data-type')) || 'dpdp';
  var DOMAIN = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
  function go() {
    var el = document.getElementById('urlInput');
    var raw = (el && el.value || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
    var q = '?type=' + type + (DOMAIN.test(raw) ? '&domain=' + encodeURIComponent(raw) : '');
    location.href = '/start/' + q;
  }
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (t && t.closest && t.closest('#scanBtn')) { e.preventDefault(); e.stopImmediatePropagation(); go(); }
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target && e.target.id === 'urlInput') { e.preventDefault(); e.stopImmediatePropagation(); go(); }
  }, true);
})();
