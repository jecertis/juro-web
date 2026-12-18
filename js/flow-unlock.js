// Unlock section (report pricing v3, ruled 2026-12-17). One implementation shared by the dashboard
// paywall and /account/pricing.html so the copy and prices cannot drift. API data only via textContent.
(function () {
  var F = window.JuroFlow;
  var U = (F.unlock = {});
  var NAMES = { dpdp: 'DPDP', soc2: 'SOC 2' };
  var GST_PERCENT = 18;
  var NS = 'http://www.w3.org/2000/svg';

  function gstOn(base) { return Math.round(base * GST_PERCENT / 100); }
  // Exact rupees and paise, for the order summary ("Rs 1,178.82").
  function rupees(minor) {
    var v = minor / 100;
    return '\u20B9' + v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  U.gstOn = gstOn;
  U.rupees = rupees;

  // Same rows on every card, ticked or crossed. Columns: project, year, month, once (approved mockup, Main screen).
  var FEATURES = [
    ['What to fix, finding by finding', true, true, true, true],
    ['Signed PDF report', true, true, true, true],
    ['One re-check after 30 days', true, true, true, true],
    ['Monthly re-scan and score history', false, true, true, false],
    ['Change alerts when something breaks', false, true, true, false],
    ['A current signed report to share with buyers', false, true, true, false],
    ['Our team does the readiness work with you', true, false, false, false],
    ['SOC 2 report from an independent CPA firm', true, false, false, false]
  ];

  function icon(on) {
    var s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '16'); s.setAttribute('height', '16');
    s.setAttribute('role', 'img'); s.setAttribute('aria-label', on ? 'Included' : 'Not included');
    s.setAttribute('class', on ? 'ico yes' : 'ico no');
    var p = document.createElementNS(NS, 'path');
    p.setAttribute('d', on ? 'M5 12l5 5 9-10' : 'M6 6l12 12M18 6L6 18');
    p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', on ? '3' : '2.5');
    s.appendChild(p);
    return s;
  }

  function planFor(plans, fw) { return (plans || []).filter(function (p) { return p.product === fw; })[0]; }
  function optFor(plan, interval) {
    if (!plan) return null;
    return plan.options.filter(function (o) { return o.interval === interval && o.currency === 'INR'; })[0] || null;
  }

  function longDate(iso) {
    var d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  // Pure: what the buyer pays for the selected card, in minor units (GST 18% on the amount charged).
  U.summary = function (kind, base, credit) {
    var out = { base: base, gst: gstOn(base), total: base + gstOn(base), creditBase: 0, firstTotal: null, freeMonths: false };
    if (kind === 'once' || !credit || !(credit.credit_base_minor > 0)) return out;
    if (kind === 'year') {
      var off = Math.min(credit.credit_base_minor, base), rb = base - off;
      out.creditBase = off; out.firstTotal = rb + gstOn(rb);
    } else out.freeMonths = true;
    return out;
  };

  /**
   * cfg: { id, fw, plans, oneTime, credit, otpNotice, source ('dashboard'|'pricing'), fwChoice, omitOnetime,
   *        onFramework(fw), onTalk(btn)|talkHref, onBuy(kind, btn), loggedIn }
   */
  U.render = function (root, cfg, state) {
    state = state || { sel: 'year' };
    if (cfg.omitOnetime && state.sel === 'once') state.sel = 'year';
    root.textContent = '';
    var plan = planFor(cfg.plans, cfg.fw);
    var yo = optFor(plan, 'annual'), mo = optFor(plan, 'monthly');
    var ot = cfg.oneTime && typeof cfg.oneTime.base_minor === 'number' ? cfg.oneTime : null;
    var sec = F.el('section', 'unlock');
    if (cfg.id) sec.id = cfg.id;
    var hid = (cfg.id || 'unlock') + '-h';
    sec.setAttribute('aria-labelledby', hid);
    var head = F.el('div', 'uhead');
    var hl = F.el('div');
    hl.appendChild(F.el('p', 'ueyebrow', 'UNLOCK YOUR REPORT'));
    var h = F.el('h2', null, 'What to fix, plus a signed report you can send to buyers'); h.id = hid; hl.appendChild(h);
    head.appendChild(hl);
    head.appendChild(F.el('span', 'uper-note', 'Report prices per domain, + GST'));
    sec.appendChild(head);

    if (cfg.fwChoice) {
      var tg = F.el('div', 'toggle'); tg.setAttribute('role', 'group'); tg.setAttribute('aria-label', 'Framework');
      ['dpdp', 'soc2'].forEach(function (k) {
        var b = F.el('button', null, NAMES[k]); b.type = 'button'; b.setAttribute('aria-pressed', String(cfg.fw === k));
        b.addEventListener('click', function () { if (cfg.fw !== k) { F.trackEvent('flow_scan_switched', k); cfg.onFramework(k); } });
        tg.appendChild(b);
      });
      sec.appendChild(tg);
    }

    if (cfg.credit && typeof cfg.credit.credit_base_minor === 'number' && cfg.credit.credit_base_minor > 0) {
      var cn = F.el('div', 'note', 'You bought the one-time report for this domain. Subscribe' + (cfg.credit.expires_at ? ' by ' + longDate(cfg.credit.expires_at) : ' within 30 days') + ': 3 months free on monthly, or ' + F.money(cfg.credit.credit_base_minor, 'INR') + ' off your first year.');
      cn.setAttribute('role', 'status'); sec.appendChild(cn);
    }

    // Card order (approved mockup): Project by quote first, then Yearly (default), Monthly, One-time.
    // The Project card never shows a price; it opens the enquiry form.
    var defs = [
      { k: 'project', col: 1, title: 'Project, done with you', flag: 'MOST COMPLETE', sub: 'DPDP readiness or SOC 2 Type 1. Priced after a short call.' },
      { k: 'year', col: 2, title: 'Yearly', flag: 'BEST VALUE', o: yo, unit: '/ year', cta: 'Choose yearly' },
      { k: 'month', col: 3, title: 'Monthly', o: mo, unit: '/ month', cta: 'Choose monthly' }
    ];
    if (ot && !cfg.omitOnetime) defs.push({ k: 'once', col: 4, title: 'One-time report', unit: 'once', cta: 'Buy once' });
    var grp = F.el('div', 'ucards'); grp.setAttribute('role', 'radiogroup'); grp.setAttribute('aria-label', 'Choose an option');
    var radios = [];
    function pick(k) {
      if (state.sel === k) return;
      state.sel = k;
      F.trackEvent('flow_interval_changed', k === 'year' ? 'annual' : k === 'month' ? 'monthly' : 'onetime');
      U.render(root, cfg, state);
      var again = root.querySelector('.uhd[aria-checked=true]'); if (again) again.focus();
    }
    defs.forEach(function (d) {
      var isProj = d.k === 'project';
      var on = !isProj && state.sel === d.k;
      var base = isProj ? null : d.k === 'once' ? ot.base_minor : (d.o ? d.o.base_minor : null);
      var card = F.el('div', 'ucard' + (on ? ' sel' : '') + (isProj ? ' project' : ''));
      card.setAttribute('data-kind', d.k);
      if (d.flag) card.appendChild(F.el('span', 'uflag' + (isProj ? ' white' : ''), d.flag));
      var hd;
      if (isProj) hd = F.el('div', 'uhd');
      else {
        hd = F.el('button', 'uhd'); hd.type = 'button'; hd.setAttribute('role', 'radio'); hd.setAttribute('aria-checked', String(on));
        hd.tabIndex = on ? 0 : -1;
        hd.addEventListener('click', function () { pick(d.k); });
        hd.addEventListener('keydown', function (e) {
          var i = radios.indexOf(hd);
          if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); radios[(i + 1) % radios.length].click(); }
          else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); radios[(i + radios.length - 1) % radios.length].click(); }
        });
        radios.push(hd);
      }
      hd.appendChild(F.el('span', 'uname', d.title));
      var price = F.el('span', 'uprice');
      var sub;
      if (isProj) { price.appendChild(F.el('span', 'pnum', 'By quote')); sub = d.sub; }
      else if (base === null) { price.appendChild(F.el('span', 'muted', 'Not available yet')); sub = ''; }
      else {
        // Strike only a list price we really charge: the founding option carries it, a list option never does.
        if (d.k !== 'once' && d.o.founding && d.o.struck_minor) price.appendChild(F.el('s', null, F.money(d.o.struck_minor, 'INR')));
        price.appendChild(F.el('span', 'pnum', F.money(base, 'INR')));
        price.appendChild(F.el('span', 'pper', d.unit));
        if (d.k === 'year') sub = (d.o.founding ? 'Founding price, first 50. About ' : 'About ') + F.money(Math.round(base / 1200) * 100, 'INR') + ' a month.';
        else if (d.k === 'month') sub = (d.o.founding ? 'Founding price, first 50 customers. ' : '') + 'Cancel any time.';
        else sub = 'Just this scan. No monitoring.';
      }
      hd.appendChild(price);
      hd.appendChild(F.el('span', 'usub', sub));
      card.appendChild(hd);
      var ul = F.el('ul', 'ufeat');
      FEATURES.forEach(function (f) {
        var yes = f[d.col];
        var li = F.el('li', yes ? null : 'off');
        li.appendChild(icon(yes)); li.appendChild(F.el('span', null, f[0]));
        ul.appendChild(li);
      });
      card.appendChild(ul);
      var cta;
      if (isProj) {
        if (cfg.onTalk) { cta = F.el('button', 'ucta', 'Talk to us'); cta.type = 'button'; cta.addEventListener('click', function () { cfg.onTalk(cta); }); }
        else { cta = F.el('a', 'ucta', 'Talk to us'); cta.href = cfg.talkHref; }
      } else { cta = F.el('button', 'ucta', d.cta); cta.type = 'button'; cta.addEventListener('click', function () { pick(d.k); }); }
      card.appendChild(cta);
      grp.appendChild(card);
    });
    sec.appendChild(grp);

    // Order summary for the selected card (styled as the mockup's Checkout order summary): GST 18% shown, totals exact.
    var cur = defs.filter(function (d) { return d.k === state.sel; })[0];
    var sum = F.el('div', 'usum'); sum.setAttribute('aria-live', 'polite');
    var base = cur.k === 'once' ? ot.base_minor : (cur.o ? cur.o.base_minor : null);
    var cta = F.el('button', 'btn yellow', ''); cta.type = 'button';
    if (base === null) { sum.appendChild(F.el('p', 'muted', 'This option is not on sale yet. Email help@jurocompliant.com.')); cta.disabled = true; cta.textContent = 'Not available'; }
    else {
      var s = U.summary(cur.k, base, cfg.credit);
      var gstNow = cur.k === 'once' && typeof ot.gst_minor === 'number' ? ot.gst_minor : s.gst;
      var tot = base + gstNow;
      sum.appendChild(F.el('p', 'usum-h', 'ORDER SUMMARY'));
      function line(a, b, cls) { var r = F.el('div', 'usum-row' + (cls ? ' ' + cls : '')); r.appendChild(F.el('span', null, a)); r.appendChild(F.el('span', null, b)); sum.appendChild(r); }
      var what = cur.k === 'once' ? 'One-time report' : cur.k === 'year' ? 'Monitoring, yearly' : 'Monitoring, monthly';
      line(what + ' (' + NAMES[cfg.fw] + ')', rupees(base));
      line('GST ' + GST_PERCENT + '%', rupees(gstNow));
      var label, shown, verb, terms;
      if (cur.k === 'once') { label = 'Pay now'; shown = tot; verb = 'Pay ' + rupees(tot); terms = 'One payment. Credited in full if you subscribe within 30 days.'; }
      else if (cur.k === 'year') {
        label = s.firstTotal !== null ? 'First charge' : 'Each year'; shown = s.firstTotal !== null ? s.firstTotal : tot;
        if (s.firstTotal !== null) line('One-time report credit', '-' + rupees(s.creditBase), 'credit');
        verb = 'Set up autopay: ' + rupees(shown) + (s.firstTotal !== null ? ' first year' : ' / yr');
        terms = 'You approve an autopay mandate once (UPI or card). Renews yearly' + (s.firstTotal !== null ? ' at ' + rupees(tot) : '') + '; cancel any time from your dashboard.';
      } else {
        label = s.freeMonths ? 'Each month, after 3 free months' : 'Each month'; shown = tot;
        if (s.freeMonths) line('One-time report credit', 'First 3 months free', 'credit');
        verb = 'Set up autopay: ' + rupees(tot) + ' / mo';
        terms = 'You approve an autopay mandate once (UPI or card). Renews monthly; cancel any time from your dashboard.';
      }
      var totRow = F.el('div', 'usum-total'); totRow.appendChild(F.el('span', null, label)); totRow.appendChild(F.el('b', null, rupees(shown))); sum.appendChild(totRow);
      sum.appendChild(F.el('p', 'muted usum-terms', terms));
      if (cur.k !== 'once' && cur.o && cur.o.renewal_needs_otp && cfg.otpNotice) sum.appendChild(F.el('p', 'muted otp', cfg.otpNotice));
      cta.textContent = cfg.loggedIn === false ? 'Start with a free scan' : verb;
    }
    cta.addEventListener('click', function () { cfg.onBuy(cur.k, cta); });
    sum.appendChild(cta);
    sec.appendChild(sum);

    // Footnote, verbatim from the mockup. The seats sentence appears only while founding places really are open.
    var left = plan && typeof plan.founding_seats_left === 'number' ? plan.founding_seats_left : 0;
    var offerBase = ot ? F.money(ot.base_minor, 'INR') : '\u20B92,999';
    var foot = 'Paid securely with Razorpay: UPI, cards, netbanking. ';
    if (left > 0 && ((yo && yo.founding) || (mo && mo.founding))) foot += 'Founding monthly price for the first 50 customers: ' + left + ' of 50 left. ';
    foot += 'Bought the one-time report? Subscribe within 30 days: 3 months free on monthly, or ' + offerBase + ' off your first year.';
    sec.appendChild(F.el('p', 'ufoot', foot));
    root.appendChild(sec);
  };

  // ---- checkout ------------------------------------------------------------

  function loadRazorpay(ok, fail) {
    if (window.Razorpay) return ok();
    var s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.async = true;
    s.onload = ok; s.onerror = fail;
    document.head.appendChild(s);
  }

  /** Start checkout for kind 'year' | 'month' | 'once'. msg is a node that receives error text. */
  U.buy = function (kind, fw, btn, msg, source) {
    msg.textContent = '';
    if (!F.session()) { location.href = '/start/?type=' + (fw === 'soc2' ? 'soc2' : 'dpdp'); return; }
    var old = btn.textContent;
    function reset() { btn.disabled = false; btn.textContent = old; }
    function fail(text) { reset(); msg.appendChild(F.el('div', 'err', text)); }
    btn.disabled = true; btn.textContent = 'Opening checkout...';
    if (kind === 'once') {
      F.trackEvent('flow_onetime_clicked', fw + ':' + source);
      F.call('POST', '/flow/checkout/once', { framework: fw }).then(function (r) {
        if (r.status === 401) { F.clearSession(); location.href = '/account/'; return; }
        if (!r.ok) return fail(F.err(r.body.error));
        var b = r.body;
        try { sessionStorage.setItem('juro_once', '1'); } catch (e) {}
        // Real orders carry key_id + order_id for Razorpay Checkout. The local demo provider returns a checkout_url instead.
        var real = typeof b.key_id === 'string' && /^rzp_(test|live)_[A-Za-z0-9]{6,40}$/.test(b.key_id) && typeof b.order_id === 'string' && /^order_[A-Za-z0-9]{6,40}$/.test(b.order_id) && Number.isInteger(b.amount_minor) && b.amount_minor > 0;
        if (!real) {
          if (F.checkoutUrlOk(b.checkout_url)) { location.href = b.checkout_url; return; }
          return fail('Checkout could not be opened. Please try again or email us.');
        }
        loadRazorpay(function () {
          var rz = new window.Razorpay({
            key: b.key_id, order_id: b.order_id, amount: b.amount_minor, currency: 'INR',
            name: 'JuroCompliant', description: 'One-time ' + NAMES[fw] + ' report', theme: { color: '#F5C400' },
            // The browser callback only moves the visitor on. Access is granted by the payment webhook.
            handler: function () { location.href = '/account/?checkout=success'; },
            modal: { ondismiss: reset }
          });
          rz.on('payment.failed', function () { fail('The payment failed. Nothing was charged and nothing was unlocked.'); });
          rz.open();
        }, function () { fail('Checkout could not be opened. Please try again or email us.'); });
      }).catch(function () { fail(F.err('network_error')); });
      return;
    }
    F.trackEvent('flow_subscribe_clicked', fw + ':' + source);
    F.call('POST', '/flow/checkout', { product: fw, interval: kind === 'year' ? 'annual' : 'monthly', currency: 'INR' }).then(function (r) {
      if (r.status === 401) { F.clearSession(); location.href = '/account/'; return; }
      if (!r.ok) return fail(F.err(r.body.error));
      try { if (typeof r.body.credit_minor === 'number' && r.body.credit_minor > 0) sessionStorage.setItem('juro_upgrade_refund', '1'); else sessionStorage.removeItem('juro_upgrade_refund'); } catch (e) {}
      if (!F.checkoutUrlOk(r.body.checkout_url)) return fail('Checkout could not be opened. Please try again or email us.');
      location.href = r.body.checkout_url;
    }).catch(function () { fail(F.err('network_error')); });
  };
})();
