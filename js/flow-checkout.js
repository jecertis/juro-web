// /account/checkout.html : the separate checkout step (report pricing v3, approved mockup "Checkout" screen).
// Plan picker (Yearly default, Monthly, One-time), order summary with GST, Terms/Refund line, pay button.
// The payment logic is F.unlock.buy in flow-unlock.js, unchanged: POST /flow/checkout and /flow/checkout/once.
// Only fields the API accepts are collected: none. The invoice email is shown from the login, not asked for.
(function () {
  var F = window.JuroFlow, U = F.unlock;
  var $ = function (id) { return document.getElementById(id); };
  var q = new URLSearchParams(location.search);
  var fw = q.get('fw') === 'soc2' ? 'soc2' : 'dpdp';
  var sel = ['year', 'month', 'once'].indexOf(q.get('plan')) >= 0 ? q.get('plan') : 'year';
  var pricing = {}, me = null;

  if (!F.session()) { location.replace('/start/?type=' + fw); return; }

  function optFor(kind) {
    var plan = U.plan(pricing.plans || [], fw);
    return kind === 'once' ? null : U.opt(plan, kind === 'year' ? 'annual' : 'monthly');
  }
  function baseFor(kind) {
    if (kind === 'once') return pricing.one_time && typeof pricing.one_time.base_minor === 'number' ? pricing.one_time.base_minor : null;
    var o = optFor(kind); return o ? o.base_minor : null;
  }

  function planRows() {
    var rows = [
      { k: 'year', tab: 'Yearly \u00b7 best value', unit: ' / yr' },
      { k: 'month', tab: 'Monthly', unit: ' / mo' },
      { k: 'once', tab: 'One-time report', unit: '' }
    ];
    var host = $('coPlans'); host.textContent = '';
    var btns = [];
    rows.forEach(function (r) {
      var base = baseFor(r.k), o = optFor(r.k), on = sel === r.k;
      var b = F.el('button', 'co-plan' + (on ? ' on' : '')); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1; b.setAttribute('data-kind', r.k);
      var left = F.el('span', 'co-plan-l');
      left.appendChild(F.el('span', 'co-plan-t', r.tab));
      var note;
      if (base === null) note = 'Not available yet';
      else if (r.k === 'year') note = 'About ' + F.money(Math.round(base / 1200) * 100, 'INR') + ' a month, billed yearly' + (o.founding ? '. Founding price, first 50' : '');
      else if (r.k === 'month') note = o.founding && o.struck_minor ? 'Founding price, first 50 customers. List ' + F.money(o.struck_minor, 'INR') : 'Cancel any time';
      else note = 'Just this scan: signed report, fix guide, one re-check after 30 days';
      left.appendChild(F.el('span', 'co-plan-n', note));
      b.appendChild(left);
      b.appendChild(F.el('span', 'co-plan-p', base === null ? '' : F.money(base, 'INR') + r.unit));
      b.addEventListener('click', function () { pick(r.k); });
      b.addEventListener('keydown', function (e) {
        var i = btns.indexOf(b);
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); btns[(i + 1) % btns.length].click(); }
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); btns[(i + btns.length - 1) % btns.length].click(); }
      });
      btns.push(b); host.appendChild(b);
    });
  }

  function summary() {
    var box = $('coSum'); box.textContent = '';
    var base = baseFor(sel), ot = pricing.one_time || {}, o = optFor(sel);
    box.appendChild(F.el('p', 'usum-h', 'ORDER SUMMARY'));
    var pay = F.el('button', 'btn yellow', 'Not available'); pay.type = 'button'; pay.id = 'coPay';
    if (base === null) {
      box.appendChild(F.el('p', 'muted', 'This option is not on sale yet. Email help@jurocompliant.com.'));
      pay.disabled = true;
    } else {
      var s = U.orderSummary({ kind: sel, fw: fw, base: base, gstMinor: ot.gst_minor, credit: pricing.onetime_credit || null, otpNotice: typeof pricing.renewal_otp_notice === 'string' ? pricing.renewal_otp_notice : '', needsOtp: !!(o && o.renewal_needs_otp) });
      var line = function (a, b, cls) { var r = F.el('div', 'usum-row' + (cls ? ' ' + cls : '')); r.appendChild(F.el('span', null, a)); r.appendChild(F.el('span', null, b)); box.appendChild(r); };
      line(s.what, U.rupees(s.base));
      line('GST 18%', U.rupees(s.gst), 'dim');
      if (s.credit) line(s.credit.label, s.credit.value, 'credit');
      var tr = F.el('div', 'usum-total'); tr.appendChild(F.el('span', null, s.totalLabel)); tr.appendChild(F.el('b', null, U.rupees(s.total))); box.appendChild(tr);
      box.appendChild(F.el('p', 'muted usum-terms', s.terms));
      if (s.otp) box.appendChild(F.el('p', 'muted otp', s.otp));
      pay.textContent = s.cta;
      pay.addEventListener('click', function () { U.buy(sel, fw, pay, $('cmsg'), 'checkout'); });
    }
    box.appendChild(pay);
    var fine = F.el('p', 'co-fine', 'Opens Razorpay checkout: UPI, cards, netbanking. By paying you agree to the ');
    var t = F.el('a', null, 'Terms'); t.href = '/terms';
    var r = F.el('a', null, 'Refund policy'); r.href = '/refund-policy';
    fine.appendChild(t); fine.appendChild(document.createTextNode(' and ')); fine.appendChild(r); fine.appendChild(document.createTextNode('.'));
    box.appendChild(fine);
  }

  function pick(k) {
    if (sel === k) return;
    sel = k;
    F.trackEvent('flow_interval_changed', k === 'year' ? 'annual' : k === 'month' ? 'monthly' : 'onetime');
    try { history.replaceState(null, '', '/account/checkout.html?plan=' + k + '&fw=' + fw); } catch (e) {}
    $('cmsg').textContent = '';
    draw();
    var again = $('coPlans').querySelector('[aria-checked=true]'); if (again) again.focus();
  }

  function draw() { planRows(); summary(); }

  Promise.all([F.call('GET', '/flow/pricing'), F.call('GET', '/flow/me')]).then(function (rs) {
    if (rs[1].status === 401) { F.clearSession(); location.replace('/account/'); return; }
    if (!rs[1].ok) throw new Error('me');
    pricing = rs[0].body || {}; me = rs[1].body;
    if (me.entitlement && me.entitlement.active) { location.replace('/account/'); return; }
    var fl = $('forline'); fl.textContent = 'Report for ';
    fl.appendChild(F.el('strong', null, typeof me.domain === 'string' ? me.domain : '')); fl.appendChild(document.createTextNode('. The invoice comes from JeCertis Private Limited with GST.'));
    $('coEmail').textContent = typeof me.email === 'string' ? me.email : '';
    if (pricing.onetime_credit && typeof pricing.onetime_credit.credit_base_minor === 'number' && pricing.onetime_credit.credit_base_minor > 0) {
      var n = F.el('div', 'note', 'You bought the one-time report for this domain. Subscribe within 30 days: 3 months free on monthly, or ' + F.money(pricing.onetime_credit.credit_base_minor, 'INR') + ' off your first year.');
      n.setAttribute('role', 'status'); fl.parentNode.insertBefore(n, $('cmsg'));
    }
    $('coGrid').hidden = false;
    draw();
  }).catch(function () { $('cmsg').appendChild(F.el('div', 'err', 'Could not load checkout. Please try again or email help@jurocompliant.com.')); });
})();
