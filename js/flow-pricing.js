// /account/pricing.html : report pricing v3. Unlock section (Projects row, Yearly / Monthly / One-time),
// real founding seats, honest strikeout. The cards link to /account/checkout.html (flow-checkout.js).
(function () {
  var F = window.JuroFlow;
  var $ = function (id) { return document.getElementById(id); };
  var pricing = {}, me = null, state = { sel: 'year' }, contactEmail = 'help@jurocompliant.com';

  function currentPlan(e) {
    var box = $('current'); box.textContent = '';
    var c = F.el('div', 'card');
    c.appendChild(F.el('b', null, 'Your current plan: ' + (e.interval === 'annual' ? 'yearly' : 'monthly') + ', covers your DPDP and SOC 2 reports'));
    c.appendChild(F.el('div', 'muted', e.period_end ? (e.cancelled ? 'Access until ' : 'Renews around ') + e.period_end.slice(0, 10) + '.' : ''));
    var a = F.el('a', 'btn ghost', 'Go to dashboard'); a.href = '/account/'; a.style.marginTop = '10px';
    c.appendChild(a); box.appendChild(c);
  }

  function draw() {
    if (me && me.entitlement && me.entitlement.active) { currentPlan(me.entitlement); $('unlockRoot').textContent = ''; return; }
    F.unlock.render($('unlockRoot'), {
      id: 'unlock', plans: pricing.plans || [], plan: pricing.plan || null, oneTime: pricing.one_time || null,
      credit: pricing.onetime_credit || null, otpNotice: typeof pricing.renewal_otp_notice === 'string' ? pricing.renewal_otp_notice : '',
      source: 'pricing', loggedIn: !!F.session(),
      talkHref: '/account/?enquiry=dpdp_assessment'
    }, state);
  }

  var meP = F.session() ? F.call('GET', '/flow/me').then(function (r) {
    if (!r.ok) return;
    me = r.body;
    if (!(me.entitlement && me.entitlement.active)) $('freeNote').hidden = false;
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
