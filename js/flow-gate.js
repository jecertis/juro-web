// Flow v2 gate (BL-MKT-133). Loaded synchronously in <head> after /config.js on
// /start/ and /account/. While window.JURO_FLOW_V2 is false these pages send
// the visitor to the pre-flow equivalent, so nothing new is reachable.
(function () {
  if (window.JURO_FLOW_V2 === true) return;
  var me = document.currentScript;
  var to = (me && me.getAttribute('data-fallback')) || '/';
  if (to === '/dpdp/') {
    var t = new URLSearchParams(location.search).get('type');
    if (t === 'soc2') to = '/soc2/';
  }
  location.replace(to);
})();
