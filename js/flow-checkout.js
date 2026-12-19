// /account/checkout.html : the separate checkout step (report pricing v3, approved mockup "Checkout" screen).
// Plan picker (Yearly default, Monthly, One-time), order summary with GST, Terms/Refund line, pay button.
// The payment logic is F.unlock.buy in flow-unlock.js, unchanged: POST /flow/checkout and /flow/checkout/once.
// Billing details (optional GST invoice: company name, GSTIN, state) go only in the POST body of the existing
// checkout calls. They are never put in a URL, storage, console or a clickstream event. The server is the authority.
(function () {
  var F = window.JuroFlow, U = F.unlock;
  var $ = function (id) { return document.getElementById(id); };
  var q = new URLSearchParams(location.search);
  var sel = ['year', 'month', 'once'].indexOf(q.get('plan')) >= 0 ? q.get('plan') : 'year';
  var pricing = {}, me = null, states = [], saved = null, removed = false, fields = {};

  if (!F.session()) { location.replace('/start/?type=dpdp'); return; }

  function optFor(kind) {
    var plan = U.plan(pricing.plans || [], pricing.plan);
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
      else if (r.k === 'year') note = U.billedLine(base) + (o.founding ? '. Founding price, first 50' : '');
      else if (r.k === 'month') note = U.billedLine(base) + (o.founding && o.struck_minor ? '. Founding price, first 50 customers. List ' + (U.usd('month', false, true) !== null ? U.dollars(U.usd('month', false, true)) : F.money(o.struck_minor, 'INR')) : '. Cancel any time');
      else note = U.billedLine(base) + '. Your scan results: fixes, signed report, and one re-check after 30 days (DPDP or SOC 2)';
      left.appendChild(F.el('span', 'co-plan-n', note));
      b.appendChild(left);
      var usd = base === null ? null : U.usd(r.k, r.k === 'once' ? true : !!(o && o.founding));
      b.appendChild(F.el('span', 'co-plan-p', base === null ? '' : (usd === null ? F.money(base, 'INR') : U.dollars(usd)) + r.unit));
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
      var s = U.orderSummary({ kind: sel, base: base, gstMinor: ot.gst_minor, credit: pricing.onetime_credit || null, otpNotice: typeof pricing.renewal_otp_notice === 'string' ? pricing.renewal_otp_notice : '', needsOtp: !!(o && o.renewal_needs_otp) });
      var line = function (a, b, cls) { var r = F.el('div', 'usum-row' + (cls ? ' ' + cls : '')); r.appendChild(F.el('span', null, a)); r.appendChild(F.el('span', null, b)); box.appendChild(r); };
      line(s.what, U.rupees(s.base));
      line('GST 18%', U.rupees(s.gst), 'dim');
      if (s.credit) line(s.credit.label, s.credit.value, 'credit');
      var tr = F.el('div', 'usum-total'); tr.appendChild(F.el('span', null, s.totalLabel)); tr.appendChild(F.el('b', null, U.rupees(s.total))); box.appendChild(tr);
      box.appendChild(F.el('p', 'muted usum-terms', s.terms));
      if (s.otp) box.appendChild(F.el('p', 'muted otp', s.otp));
      pay.textContent = s.cta;
      pay.addEventListener('click', function () {
        $('cmsg').textContent = '';
        var bad = validate();
        if (bad) { fields[bad].input.focus(); return; }
        U.buy(sel, pay, $('cmsg'), 'checkout', { billing: billingValue(), email: me && typeof me.email === 'string' ? me.email : '', onError: onServerError });
      });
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
    try { history.replaceState(null, '', '/account/checkout.html?plan=' + k); } catch (e) {}
    $('cmsg').textContent = '';
    draw();
    var again = $('coPlans').querySelector('[aria-checked=true]'); if (again) again.focus();
  }


  // ---- GST billing form ------------------------------------------------------
  var CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  var SHAPE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
  function gstinCheck(g) {
    if (!SHAPE.test(g)) return 'gstin_invalid_format';
    var sum = 0;
    for (var i = 0; i < 14; i++) { var v = CHARSET.indexOf(g.charAt(i)) * (i % 2 === 0 ? 1 : 2); sum += Math.floor(v / 36) + (v % 36); }
    return CHARSET.charAt((36 - (sum % 36)) % 36) === g.charAt(14) ? 'ok' : 'gstin_invalid_checksum';
  }
  var MSG = {
    company: 'Enter the registered business name (2 to 120 characters).',
    gstin_invalid_format: 'A GSTIN has 15 characters, for example 22AAAAA0000A1Z5. Check for a missing or extra character.',
    gstin_invalid_checksum: 'This GSTIN does not pass the check. Check each character against your GST certificate.',
    state_required: 'Choose the state on the GST registration.',
    gstin_state_mismatch: 'The state does not match the first two digits of the GSTIN.',
    gstin_needs_company: 'Add the registered business name to go with the GSTIN.'
  };
  // Server error code -> [field, message]. Raw codes are never shown.
  var SERVER = {
    billing_company_invalid: ['company', MSG.company], billing_state_invalid: ['state', MSG.state_required],
    gstin_state_mismatch: ['state', MSG.gstin_state_mismatch], gstin_invalid_format: ['gstin', MSG.gstin_invalid_format],
    gstin_invalid_checksum: ['gstin', MSG.gstin_invalid_checksum], billing_incomplete: ['gstin', 'A GSTIN needs the business name and the state as well. Fill in all three, or clear the GSTIN.'],
    billing_invalid: ['top', 'We could not read the billing details. Check them and try again.']
  };

  function field(name, label, input, hint) {
    var w = F.el('div', 'co-field'), l = F.el('label', null, label); l.setAttribute('for', 'co-' + name);
    input.id = 'co-' + name; input.setAttribute('aria-describedby', 'coerr-' + name);
    var e = F.el('p', 'co-err'); e.id = 'coerr-' + name; e.hidden = true;
    w.appendChild(l); w.appendChild(input);
    if (hint) w.appendChild(F.el('p', 'co-hint', hint));
    w.appendChild(e); fields[name] = { input: input, err: e };
    return w;
  }
  function setErr(name, text) {
    var f = fields[name]; if (!f) return;
    f.err.textContent = text || ''; f.err.hidden = !text;
    if (text) f.input.setAttribute('aria-invalid', 'true'); else f.input.removeAttribute('aria-invalid');
  }
  function clearErrs() { ['company', 'gstin', 'state'].forEach(function (n) { setErr(n, ''); }); setErr('top', ''); }
  function vals() {
    return { company_name: fields.company.input.value.trim(), gstin: fields.gstin.input.value.trim().toUpperCase().replace(/\s+/g, ''), state: fields.state.input.value };
  }
  // First failing field name, or '' when the form is fine (or empty). Messages are set on the fields.
  function validate() {
    clearErrs();
    var v = vals(), bad = '';
    var any = !!(v.company_name || v.gstin || v.state);
    if (!any) return '';
    function fail(n, t) { setErr(n, t); if (!bad) bad = n; }
    if (v.company_name.length < 2 || v.company_name.length > 120) fail('company', MSG.company);
    if (v.gstin) {
      var c = gstinCheck(v.gstin);
      if (c !== 'ok') fail('gstin', MSG[c]);
      else if (!v.state) fail('state', MSG.state_required);
      else if (v.gstin.slice(0, 2) !== v.state) fail('state', MSG.gstin_state_mismatch);
    } else if (v.state) fail('gstin', 'Add the GSTIN for this state, or clear the state to continue without one.');
    return bad;
  }
  // undefined: leave billing out (nothing saved, nothing typed). null: no billing, clears what is saved. Else the details.
  function billingValue() {
    var v = vals();
    if (!v.company_name && !v.gstin && !v.state) return saved || removed ? null : undefined;
    var b = { company_name: v.company_name };
    if (v.gstin) { b.gstin = v.gstin; b.state = v.state; }
    return b;
  }
  function onServerError(code) {
    var m = SERVER[code]; if (!m) return false;
    clearErrs(); setErr(m[0], m[1]);
    var f = fields[m[0]]; if (f) f.input.focus();
    return true;
  }
  function buildBilling() {
    var host = $('coGst'); host.textContent = '';
    host.appendChild(F.el('h3', null, 'Need a GST invoice? Add your business details'));
    host.appendChild(F.el('p', 'co-hint', 'Optional. Leave these empty to pay without GST details on the invoice.'));
    var grid = F.el('div', 'co-fields');
    var company = F.el('input'); company.type = 'text'; company.maxLength = 120; company.autocomplete = 'organization'; company.placeholder = 'Registered name';
    var gstin = F.el('input'); gstin.type = 'text'; gstin.maxLength = 15; gstin.autocomplete = 'off'; gstin.spellcheck = false; gstin.placeholder = '15 characters'; gstin.setAttribute('autocapitalize', 'characters');
    var state = F.el('select'); var o0 = F.el('option', null, 'Select state'); o0.value = ''; state.appendChild(o0);
    states.forEach(function (st) { var o = F.el('option', null, st.name); o.value = st.code; state.appendChild(o); });
    grid.appendChild(field('company', 'Company name', company));
    grid.appendChild(field('gstin', 'GSTIN (optional, for input credit)', gstin));
    grid.appendChild(field('state', 'State', state, 'Used for GST: CGST + SGST or IGST.'));
    host.appendChild(grid);
    var top = F.el('p', 'co-err'); top.id = 'coerr-top'; top.hidden = true; top.setAttribute('role', 'alert'); host.appendChild(top); fields.top = { input: top, err: top };
    var rm = F.el('button', 'linkbtn co-remove', 'Remove saved details'); rm.type = 'button'; rm.hidden = !saved;
    rm.addEventListener('click', function () {
      removed = true; company.value = ''; gstin.value = ''; state.value = ''; clearErrs(); rm.hidden = true;
      host.querySelector('.co-removed').hidden = false;
    });
    host.appendChild(rm);
    var note = F.el('p', 'co-hint co-removed', 'Saved details will be removed when you pay.'); note.hidden = true; host.appendChild(note);
    gstin.addEventListener('input', function () {
      var pos = gstin.selectionStart; gstin.value = gstin.value.toUpperCase().replace(/\s+/g, ''); try { gstin.setSelectionRange(pos, pos); } catch (e) {}
      setErr('gstin', '');
      if (gstin.value.length >= 2 && states.some(function (st) { return st.code === gstin.value.slice(0, 2); })) { state.value = gstin.value.slice(0, 2); setErr('state', ''); }
    });
    gstin.addEventListener('blur', function () {
      var g = gstin.value; if (!g) return;
      var c = gstinCheck(g); setErr('gstin', c === 'ok' ? '' : MSG[c]);
    });
    state.addEventListener('change', function () { setErr('state', ''); });
    company.addEventListener('input', function () { setErr('company', ''); });
    if (saved) {
      company.value = saved.company_name || ''; gstin.value = saved.gstin || '';
      if (saved.state) state.value = saved.state;
    }
  }

  function draw() { planRows(); summary(); }

  Promise.all([F.call('GET', '/flow/pricing'), F.call('GET', '/flow/me')]).then(function (rs) {
    if (rs[1].status === 401) { F.clearSession(); location.replace('/account/'); return; }
    if (!rs[1].ok) throw new Error('me');
    pricing = rs[0].body || {}; me = rs[1].body;
    states = Array.isArray(pricing.gst_states) ? pricing.gst_states.filter(function (x) { return x && typeof x.code === 'string' && typeof x.name === 'string'; }) : [];
    saved = me.billing && typeof me.billing === 'object' ? me.billing : null;
    if (me.entitlement && me.entitlement.active) { location.replace('/account/'); return; }
    var fl = $('forline'); fl.textContent = 'Report for ';
    fl.appendChild(F.el('strong', null, typeof me.domain === 'string' ? me.domain : '')); fl.appendChild(document.createTextNode('. The invoice comes from JeCertis Private Limited with GST.'));
    $('coEmail').textContent = typeof me.email === 'string' ? me.email : '';
    if (pricing.onetime_credit && typeof pricing.onetime_credit.credit_base_minor === 'number' && pricing.onetime_credit.credit_base_minor > 0) {
      var n = F.el('div', 'note', 'You bought the one-time report for this domain. Subscribe within 30 days: 3 months free on monthly, or ' + F.money(pricing.onetime_credit.credit_base_minor, 'INR') + ' + GST off your first year.');
      n.setAttribute('role', 'status'); fl.parentNode.insertBefore(n, $('cmsg'));
    }
    $('coGrid').hidden = false;
    buildBilling();
    draw();
  }).catch(function () { $('cmsg').appendChild(F.el('div', 'err', 'Could not load checkout. Please try again or email help@jurocompliant.com.')); });
})();
