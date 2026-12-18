// /account/pricing.html : report pricing v3. Unlock section (Projects row, Yearly / Monthly / One-time),
// real founding seats, honest strikeout, order summary with GST. Checkout is in flow-unlock.js.
(function () {
  var F = window.JuroFlow;
  var $ = function (id) { return document.getElementById(id); };
  var NAMES = { dpdp: 'DPDP', soc2: 'SOC 2' };
  var qp = new URLSearchParams(location.search).get('product');
  // The old "both" plan is not sold any more: a stale link lands on DPDP.
  var fw = qp === 'soc2' ? 'soc2' : 'dpdp';
  var pricing = {}, me = null, state = { sel: 'year' }, scanFw = null, contactEmail = 'help@jurocompliant.com';

  function currentPlan(e) {
    var box = $('current'); box.textContent = '';
    var c = F.el('div', 'card');
    c.appendChild(F.el('b', null, 'Your current plan: ' + (e.product === 'both' ? 'DPDP + SOC 2' : NAMES[e.product] || '') + ' (' + (e.interval === 'annual' ? 'yearly' : 'monthly') + ')'));
    c.appendChild(F.el('div', 'muted', e.period_end ? (e.cancelled ? 'Access until ' : 'Renews around ') + e.period_end.slice(0, 10) + '.' : ''));
    var a = F.el('a', 'btn ghost', 'Go to dashboard'); a.href = '/account/'; a.style.marginTop = '10px';
    c.appendChild(a); box.appendChild(c);
  }

  function draw() {
    if (me && me.entitlement && me.entitlement.active) { currentPlan(me.entitlement); $('unlockRoot').textContent = ''; return; }
    var svc = fw === 'soc2' ? 'soc2_type1' : 'dpdp_assessment';
    F.unlock.render($('unlockRoot'), {
      id: 'unlock', fw: fw, fwChoice: true, plans: pricing.plans || [], oneTime: pricing.one_time || null,
      credit: pricing.onetime_credit || null, otpNotice: typeof pricing.renewal_otp_notice === 'string' ? pricing.renewal_otp_notice : '',
      source: 'pricing', loggedIn: !!F.session(),
      onFramework: function (k) { fw = k; draw(); },
      talkHref: '/account/?enquiry=' + svc,
      onBuy: function (kind, btn) { F.unlock.buy(kind, fw, btn, $('pmsg'), 'pricing'); }
    }, state);
  }

  var meP = F.session() ? F.call('GET', '/flow/me').then(function (r) {
    if (!r.ok) return;
    me = r.body;
    if (!(me.entitlement && me.entitlement.active)) $('freeNote').hidden = false;
    var best = null;
    (me.scans || []).forEach(function (x) { if (!best || String(x.scanned_at) > String(best.scanned_at)) best = x; });
    if (best) scanFw = best.framework;
    if (qp !== 'soc2' && qp !== 'dpdp' && qp !== 'both' && scanFw) fw = scanFw;
  }).catch(function () {}) : Promise.resolve();

  Promise.all([F.call('GET', '/flow/pricing'), meP]).then(function (rs) {
    pricing = rs[0].body || {};
    if (typeof pricing.contact_email === 'string' && F.emailOk(pricing.contact_email)) contactEmail = pricing.contact_email;
    var active = me && me.entitlement && me.entitlement.active;
    if (pricing.returning_customer && !active) $('retMsg').appendChild(F.el('div', 'note', 'Welcome back. Founding prices are for first-time customers, so your plan is at the list price.'));
    draw();
    var target = location.hash === '#unlock' && $('unlock');
    if (target) target.scrollIntoView({ block: 'start' });
  }).catch(function () { $('pmsg').appendChild(F.el('div', 'err', 'Could not load pricing.')); });
})();
