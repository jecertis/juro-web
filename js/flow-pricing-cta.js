// /pricing.html flow v2 switch (BL-MKT-133). Runs after /config.js (both deferred).
// Only when window.JURO_FLOW_V2 is true: the three trust-report subscription
// cards link to checkout on /account/pricing.html instead of the free scan.
// Cards are matched by their tier label, so the page markup stays untouched and
// services cards (readiness check, SOC 2 audits) keep their email links.
(function () {
  if (window.JURO_FLOW_V2 !== true) return;
  var TO = { 'SOC 2 trust report': 'soc2', 'DPDP trust report': 'dpdp', 'DPDP + SOC 2': 'both' };
  var cards = document.querySelectorAll('.pricing-card');
  Array.prototype.forEach.call(cards, function (card) {
    var tier = card.querySelector('.pricing-tier');
    var key = tier && TO[tier.textContent.trim()];
    var cta = card.querySelector('a.pricing-cta');
    if (!key || !cta) return;
    cta.setAttribute('href', '/account/pricing.html' + (key === 'both' ? '' : '?product=' + key) + '#plan-' + key);
    cta.textContent = 'Subscribe';
  });
  var note = document.querySelector('.pricing-note');
  if (note) note.textContent = 'All prices in this page exclude GST. Founding prices apply to the first 50 subscribers of each plan. Subscribe from your account: the checkout page shows what is open today.';
})();
