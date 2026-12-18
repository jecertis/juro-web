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

  // Same rows on every card, ticked or crossed.
  var FEATURES = [
    ['What to fix', true, true, true],
    ['Signed PDF report', true, true, true],
    ['One re-check after 30 days', true, true, true],
    ['Monthly re-scan and score history', true, true, false],
    ['Change alerts', true, true, false],
    ['A current signed report to share with buyers', true, true, false]
  ];

  function icon(on) {
    var s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('width', '16'); s.setAttribute('height', '16');
    s.setAttribute('role', 'img'); s.setAttribute('aria-label', on ? 'Included' : 'Not included');
    s.setAttribute('class', on ? 'ico yes' : 'ico no');
    var p = document.createElementNS(NS, 'path');
    p.setAttribute('d', on ? 'M3 8.5l3.2 3.2L13 4.8' : 'M4 4l8 8M12 4l-8 8');
    p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '2'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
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
    var h = F.el('h2', null, 'Unlock the full report'); h.id = hid; sec.appendChild(h);

    if (cfg.fwChoice) {
      var tg = F.el('div', 'toggle'); tg.setAttribute('role', 'group'); tg.setAttribute('aria-label', 'Framework');
      ['dpdp', 'soc2'].forEach(function (k) {
        var b = F.el('button', null, NAMES[k]); b.type = 'button'; b.setAttribute('aria-pressed', String(cfg.fw === k));
        b.addEventListener('click', function () { if (cfg.fw !== k) { F.trackEvent('flow_framework_changed', k); cfg.onFramework(k); } });
        tg.appendChild(b);
      });
      sec.appendChild(tg);
    }

    if (cfg.credit && typeof cfg.credit.credit_base_minor === 'number' && cfg.credit.credit_base_minor > 0) {
      var cn = F.el('div', 'note', 'You bought the one-time report for this domain. Subscribe' + (cfg.credit.expires_at ? ' by ' + longDate(cfg.credit.expires_at) : ' within 30 days') + ': 3 months free on monthly, or ' + F.money(cfg.credit.credit_base_minor, 'INR') + ' off your first year.');
      cn.setAttribute('role', 'status'); sec.appendChild(cn);
    }

    // Projects: most expensive, no price on the site. Opens the enquiry form.
    var pr = F.el('div', 'unlock-projects');
    var pl = F.el('span', 'svc-name'); pl.appendChild(F.el('b', null, 'Need it done with you?')); pl.appendChild(F.el('span', 'muted', 'Projects by quote'));
    pr.appendChild(pl);
    var tb;
    if (cfg.onTalk) { tb = F.el('button', 'btn ghost', 'Talk to us'); tb.type = 'button'; tb.addEventListener('click', function () { F.trackEvent('flow_talk_clicked', cfg.source); cfg.onTalk(tb); }); }
    else { tb = F.el('a', 'btn ghost', 'Talk to us'); tb.href = cfg.talkHref; tb.addEventListener('click', function () { F.trackEvent('flow_talk_clicked', cfg.source); }); }
    pr.appendChild(tb);
    sec.appendChild(pr);

    var defs = [
      { k: 'year', title: 'Yearly', badge: 'BEST VALUE', o: yo, unit: ' / year', col: 1 },
      { k: 'month', title: 'Monthly', badge: null, o: mo, unit: ' / month', col: 2 }
    ];
    if (ot && !cfg.omitOnetime) defs.push({ k: 'once', title: 'One-time report', badge: null, o: null, unit: ' once', col: 3 });
    var grp = F.el('div', 'ucards'); grp.setAttribute('role', 'radiogroup'); grp.setAttribute('aria-label', 'How do you want to unlock the report?');
    var cards = [];
    defs.forEach(function (d) {
      var base = d.k === 'once' ? ot.base_minor : (d.o ? d.o.base_minor : null);
      var card = F.el('div', 'ucard' + (state.sel === d.k ? ' sel' : ''));
      card.setAttribute('role', 'radio'); card.setAttribute('aria-checked', String(state.sel === d.k));
      card.tabIndex = state.sel === d.k ? 0 : -1; card.setAttribute('data-kind', d.k);
      var tid = (cfg.id || 'unlock') + '-t-' + d.k;
      var top = F.el('div', 'utop'); var t = F.el('h3', null, d.title); t.id = tid; card.setAttribute('aria-labelledby', tid);
      top.appendChild(t); if (d.badge) top.appendChild(F.el('span', 'badge', d.badge));
      card.appendChild(top);
      var price = F.el('div', 'uprice');
      if (base === null) price.appendChild(F.el('span', 'muted', 'Not available yet'));
      else {
        // Strike only a list price we really charge: the founding option carries it, a list option never does.
        if (d.k !== 'once' && d.o.founding && d.o.struck_minor) price.appendChild(F.el('s', null, F.money(d.o.struck_minor, 'INR')));
        price.appendChild(document.createTextNode(F.money(base, 'INR')));
        price.appendChild(F.el('small', null, d.unit + ' + GST'));
      }
      card.appendChild(price);
      var note;
      if (d.k === 'year') note = base === null ? '' : (d.o.founding ? 'Founding price, first 50. About ' : 'About ') + F.money(Math.round(base / 1200) * 100, 'INR') + ' a month.';
      else if (d.k === 'month') note = (d.o && d.o.founding ? 'Founding price, first 50 customers. ' : '') + 'Cancel any time.';
      else note = 'Just this scan. No monitoring.';
      card.appendChild(F.el('div', 'unote', note));
      var ul = F.el('ul', 'ufeat');
      FEATURES.forEach(function (f) {
        var on = f[d.col];
        var li = F.el('li', on ? null : 'off');
        li.appendChild(icon(on)); li.appendChild(F.el('span', null, f[0]));
        ul.appendChild(li);
      });
      card.appendChild(ul);
      function pick() {
        if (state.sel === d.k) return;
        state.sel = d.k;
        F.trackEvent('flow_interval_changed', d.k === 'year' ? 'annual' : d.k === 'month' ? 'monthly' : 'onetime');
        U.render(root, cfg, state);
        var again = root.querySelector('.ucard.sel'); if (again) again.focus();
      }
      card.addEventListener('click', pick);
      card.addEventListener('keydown', function (e) {
        var i = cards.indexOf(card);
        if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); pick(); }
        else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); cards[(i + 1) % cards.length].click(); }
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); cards[(i + cards.length - 1) % cards.length].click(); }
      });
      cards.push(card); grp.appendChild(card);
    });
    sec.appendChild(grp);

    var left = plan && typeof plan.founding_seats_left === 'number' ? plan.founding_seats_left : 0;
    if (left > 0 && ((yo && yo.founding) || (mo && mo.founding))) sec.appendChild(F.el('p', 'seats', left + ' of 50 founding places open across both frameworks.'));

    // Order summary for the selected card: GST 18% shown, totals exact.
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
      if (cur.k === 'once') { label = 'Pay now'; shown = tot; verb = 'Pay ' + rupees(tot); terms = 'One payment. Credited in full toward a subscription started within 30 days.'; }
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

    var offerBase = ot ? F.money(ot.base_minor, 'INR') : '\u20B92,999';
    sec.appendChild(F.el('p', 'muted ufoot', 'Report prices per domain, + GST. Bought the one-time report? Subscribe within 30 days: 3 months free on monthly, or ' + offerBase + ' off your first year.'));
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
