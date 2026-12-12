// Delegated click and submit handlers. Replaces inline onclick/onsubmit
// attributes so the site can ship a Content-Security-Policy without
// 'unsafe-inline' for scripts (BL-MKT-134).
//   <button data-action="fnName" data-args='["a",1]'>   calls window.fnName("a", 1, element, event)
//   <form data-submit="fnName">                          calls window.fnName(event)
(function () {
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest && ev.target.closest('[data-action]');
    if (!el) return;
    var fn = window[el.getAttribute('data-action')];
    if (typeof fn !== 'function') return;
    var args = [];
    try { args = JSON.parse(el.getAttribute('data-args') || '[]'); } catch (_) {}
    fn.apply(el, args.concat([el, ev]));
  });
  document.addEventListener('submit', function (ev) {
    var form = ev.target;
    var name = form && form.getAttribute && form.getAttribute('data-submit');
    var fn = name && window[name];
    if (typeof fn === 'function') fn.call(form, ev);
  });
})();
