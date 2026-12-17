// Flow v2 gate (BL-MKT-133). Loaded synchronously in <head> after /config.js on
// /start/ and /account/. While window.JURO_FLOW_V2 is false these pages send
// the visitor to the pre-flow equivalent, so nothing new is reachable.
// The destination is always one of the literals below: the data-fallback
// attribute only selects among them and is never used as a URL itself.
(function () {
  if (window.JURO_FLOW_V2 === true) return;
  var me = document.currentScript;
  var key = me && me.getAttribute('data-fallback');
  if (key === '/dpdp/') {
    var t = new URLSearchParams(location.search).get('type');
    location.replace(t === 'soc2' ? '/soc2/' : '/dpdp/');
  } else if (key === '/pricing.html') {
    location.replace('/pricing.html');
  } else {
    location.replace('/');
  }
})();
