// Unlock section (report pricing v3, ruled 2026-12-17). One implementation shared by the dashboard
// paywall and /account/pricing.html so the copy and prices cannot drift. API data only via textContent.
(function () {
  var F = window.JuroFlow;
  var U = (F.unlock = {});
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

  // Marketed in USD, charged in INR (ruled 2026-12-19). The INR amounts always come from the API; this map only
  // supplies the USD display headline, keyed by plan kind and founding vs list. One-time has a single price.
  var USD = { month: { founding: 9, list: 15 }, year: { founding: 99, list: 149 }, once: { founding: 29, list: 29 } };
  /** USD whole dollars for a plan kind ('year' | 'month' | 'once'); list=true gives the list (struck) price. null if unknown. */
  U.usd = function (kind, founding, list) {
    var m = USD[kind]; if (!m) return null;
    return list ? m.list : (founding === false ? m.list : m.founding);
  };
  function dollars(n) { return '$' + n; }
  U.dollars = dollars;
  /** "Billed \u20B98,999 + 18% GST": the INR amount really charged, from the API. */
  U.billedLine = function (baseMinor) { return 'Billed ' + F.money(baseMinor, 'INR') + ' + ' + GST_PERCENT + '% GST'; };

  // Same rows on every priced card, ticked or crossed. Columns: year, month, once. The Project card has its own short list.
  var FEATURES = [
    ['What to fix, finding by finding + signed PDF report', true, true, true],
    ['One re-check after 30 days', true, true, true],
    ['Monthly re-scan and score history', true, true, false],
    ['Change alerts when something breaks', true, true, false],
    ['A current signed report to share with buyers', true, true, false]
  ];
  var PROJECT_FEATURES = ['Everything in Yearly', 'Our team does the readiness work with you', 'SOC 2 report from an independent CPA firm'];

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

  function planFor(plans, single) { if (single && Array.isArray(single.options)) return single; return (plans || [])[0]; }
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

  /** Link from a card to the separate checkout page, plan preselected. */
  U.checkoutHref = function (kind) {
    return '/account/checkout.html?plan=' + (kind === 'month' ? 'month' : kind === 'once' ? 'once' : 'year');
  };

  /**
   * Order summary for one plan, pure data. o = { kind, base (minor), gstMinor? (once: from the API), credit, otpNotice, needsOtp }.
   * Returns { what, base, gst, credit: {label,value}|null, totalLabel, total, cta, terms, otp }.
   */
  U.orderSummary = function (o) {
    var s = U.summary(o.kind, o.base, o.credit);
    var gstNow = o.kind === 'once' && typeof o.gstMinor === 'number' ? o.gstMinor : s.gst;
    var tot = o.base + gstNow;
    var out = { base: o.base, gst: gstNow, credit: null, otp: '' };
    out.what = o.kind === 'once' ? 'One-time report' : o.kind === 'year' ? 'Monitoring, yearly' : 'Monitoring, monthly';
    if (o.kind === 'once') { out.totalLabel = 'Pay now'; out.total = tot; out.cta = 'Pay ' + rupees(tot); out.terms = 'One payment. Credited in full if you subscribe within 30 days.'; }
    else if (o.kind === 'year') {
      out.totalLabel = s.firstTotal !== null ? 'First charge' : 'Each year'; out.total = s.firstTotal !== null ? s.firstTotal : tot;
      if (s.firstTotal !== null) out.credit = { label: 'One-time report credit', value: '-' + rupees(s.creditBase) };
      out.cta = 'Set up autopay: ' + rupees(out.total) + (s.firstTotal !== null ? ' first year' : ' / yr');
      out.terms = 'You approve an autopay mandate once (UPI or card). Renews yearly' + (s.firstTotal !== null ? ' at ' + rupees(tot) : '') + '; cancel any time from your dashboard.';
    } else {
      out.totalLabel = s.freeMonths ? 'Each month, after 3 free months' : 'Each month'; out.total = tot;
      if (s.freeMonths) out.credit = { label: 'One-time report credit', value: 'First 3 months free' };
      out.cta = 'Set up autopay: ' + rupees(tot) + ' / mo';
      out.terms = 'You approve an autopay mandate once (UPI or card). Renews monthly; cancel any time from your dashboard.';
    }
    if (o.kind !== 'once' && o.needsOtp && o.otpNotice) out.otp = o.otpNotice;
    return out;
  };
  U.plan = planFor; U.opt = optFor;

  /**
   * cfg: { id, plans, plan (the single catalog plan when the API sends one), oneTime, credit, otpNotice, source ('dashboard'|'pricing'), omitOnetime,
   *        onTalk(btn)|talkHref, loggedIn }
   */
  U.render = function (root, cfg, state) {
    state = state || { sel: 'year' };
    if (cfg.omitOnetime && state.sel === 'once') state.sel = 'year';
    root.textContent = '';
    var plan = planFor(cfg.plans, cfg.plan);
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
    head.appendChild(F.el('span', 'uper-note', 'One plan covers your DPDP and SOC 2 reports. Prices per domain, + GST.'));
    sec.appendChild(head);

    if (cfg.credit && typeof cfg.credit.credit_base_minor === 'number' && cfg.credit.credit_base_minor > 0) {
      var cn = F.el('div', 'note', 'You bought the one-time report for this domain. Subscribe' + (cfg.credit.expires_at ? ' by ' + longDate(cfg.credit.expires_at) : ' within 30 days') + ': 3 months free on monthly, or ' + F.money(cfg.credit.credit_base_minor, 'INR') + ' + GST off your first year.');
      cn.setAttribute('role', 'status'); sec.appendChild(cn);
    }

    // Card order (approved mockup): Project by quote first, then Yearly (default), Monthly, One-time.
    // The Project card never shows a price; it opens the enquiry form.
    var defs = [
      { k: 'project', title: 'Project, done with you', flag: 'MOST COMPLETE', sub: 'Priced after a short call.' },
      { k: 'year', col: 0, title: 'Yearly', flag: 'BEST VALUE', o: yo, unit: '/ year', cta: 'Choose yearly' },
      { k: 'month', col: 1, title: 'Monthly', o: mo, unit: '/ month', cta: 'Choose monthly' }
    ];
    if (ot && !cfg.omitOnetime) defs.push({ k: 'once', col: 2, title: 'One-time report', unit: 'once', cta: 'Buy once' });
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
      var sub, bill = '';
      if (isProj) { price.appendChild(F.el('span', 'pnum', 'By quote')); sub = d.sub; }
      else if (base === null) { price.appendChild(F.el('span', 'muted', 'Not available yet')); sub = ''; }
      else {
        // Strike only a list price we really charge: the founding option carries it, a list option never does.
        // Headline is USD (display map); the INR actually billed is the secondary line, taken from the API.
        var usd = U.usd(d.k, d.k === 'once' ? true : !!d.o.founding);
        var struck = d.k !== 'once' && d.o.founding && d.o.struck_minor ? U.usd(d.k, false, true) : null;
        if (usd === null) {
          if (d.k !== 'once' && d.o.founding && d.o.struck_minor) price.appendChild(F.el('s', null, F.money(d.o.struck_minor, 'INR')));
          price.appendChild(F.el('span', 'pnum', F.money(base, 'INR')));
        } else {
          if (struck) price.appendChild(F.el('s', null, dollars(struck)));
          price.appendChild(F.el('span', 'pnum', dollars(usd)));
        }
        price.appendChild(F.el('span', 'pper', d.unit));
        bill = U.billedLine(base);
        if (d.k === 'year') sub = (d.o.founding ? 'Founding price, first 50. ' : '') + (usd === null ? 'About ' + F.money(Math.round(base / 1200) * 100, 'INR') : 'About ' + dollars(Math.round(usd / 12))) + ' a month.';
        else if (d.k === 'month') sub = (d.o.founding ? 'Founding price, first 50 customers. ' : '') + 'Cancel any time.';
        else sub = 'Your scan results, one time. One re-check of DPDP or SOC 2. No monitoring.';
      }
      hd.appendChild(price);
      if (bill) hd.appendChild(F.el('span', 'ubill', bill));
      hd.appendChild(F.el('span', 'usub', sub));
      card.appendChild(hd);
      var ul = F.el('ul', 'ufeat');
      if (isProj) PROJECT_FEATURES.forEach(function (t) { var li = F.el('li'); li.appendChild(icon(true)); li.appendChild(F.el('span', null, t)); ul.appendChild(li); });
      else FEATURES.forEach(function (f) {
        var yes = f[d.col + 1];
        var li = F.el('li', yes ? null : 'off');
        li.appendChild(icon(yes)); li.appendChild(F.el('span', null, f[0]));
        ul.appendChild(li);
      });
      card.appendChild(ul);
      var cta;
      if (isProj) {
        if (cfg.onTalk) { cta = F.el('button', 'ucta', 'Talk to us'); cta.type = 'button'; cta.addEventListener('click', function () { cfg.onTalk(cta); }); }
        else { cta = F.el('a', 'ucta', 'Talk to us'); cta.href = cfg.talkHref; }
      } else if (base === null) { cta = F.el('button', 'ucta', 'Not available'); cta.type = 'button'; cta.disabled = true; }
      else { cta = F.el('a', 'ucta', d.cta); cta.href = cfg.loggedIn === false ? '/start/?type=dpdp' : U.checkoutHref(d.k); }
      card.appendChild(cta);
      grp.appendChild(card);
    });
    sec.appendChild(grp);

    // Footnote, verbatim from the mockup. The seats sentence appears only while founding places really are open.
    var left = plan && typeof plan.founding_seats_left === 'number' ? plan.founding_seats_left : 0;
    var offerBase = ot ? F.money(ot.base_minor, 'INR') : '\u20B92,499';
    var foot = 'Prices are shown in USD and billed in INR at the amounts shown, GST extra. Paid securely with Razorpay: UPI, cards, netbanking. ';
    if (left > 0 && ((yo && yo.founding) || (mo && mo.founding))) foot += 'Founding monthly price for the first 50 customers: ' + left + ' of 50 left. ';
    foot += 'Bought the one-time report? Subscribe within 30 days: 3 months free on monthly, or ' + offerBase + ' + GST off your first year.';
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

  // GST details ride only in the POST body (never a URL, storage or event). opts.billing undefined = omit (server reuses saved).
  function withBilling(body, opts) { if (opts && opts.billing !== undefined) body.billing = opts.billing; return body; }

  // Razorpay pop-up Checkout, shared by the one-time order and the subscription. extra carries order_id+amount or subscription_id.
  function openPopup(kind, btn, msg, source, opts, extra, description, fail, reset) {
    loadRazorpay(function () {
      var state = { paid: false, failed: false };
      var retry = function () { U.buy(kind, btn, msg, source, opts); };
      var o = {
        name: 'JuroCompliant', description: description, theme: { color: '#F5C400' },
        // The browser callback only moves the visitor on. Access is granted by the payment webhook, and the dashboard
        // confirms it (polling /flow/me) before it celebrates.
        handler: function () { state.paid = true; location.href = '/account/?checkout=success'; },
        // Closing the modal (without paying) is a soft "not completed", unless payment.failed already spoke.
        modal: { ondismiss: function () { reset(); if (!state.paid && !state.failed && F.pay) F.pay.failure({ variant: 'cancelled', onRetry: retry, opener: btn }); } }
      };
      Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
      if (opts && typeof opts.email === 'string' && opts.email) o.prefill = { email: opts.email };
      var rz = new window.Razorpay(o);
      rz.on('payment.failed', function (resp) {
        if (state.paid || state.failed) return;
        state.failed = true; reset();
        var reason = resp && resp.error && typeof resp.error.description === 'string' ? resp.error.description : '';
        try { rz.close(); } catch (e) {}
        if (F.pay) F.pay.failure({ variant: 'failed', reason: reason, onRetry: retry, opener: btn }); else fail('The payment failed.');
      });
      rz.open();
    }, function () { fail('Checkout could not be opened. Please try again or email us.'); });
  }

  /** Start checkout for kind 'year' | 'month' | 'once'. msg is a node that receives error text. */
  U.buy = function (kind, btn, msg, source, opts) {
    opts = opts || {};
    msg.textContent = '';
    if (!F.session()) { location.href = '/start/?type=dpdp'; return; }
    var old = btn.textContent;
    function reset() { btn.disabled = false; btn.textContent = old; }
    function fail(text) { reset(); msg.appendChild(F.el('div', 'err', text)); }
    btn.disabled = true; btn.textContent = 'Opening checkout...';
    if (kind === 'once') {
      F.trackEvent('flow_onetime_clicked', source);
      F.call('POST', '/flow/checkout/once', withBilling({}, opts)).then(function (r) {
        if (r.status === 401) { F.clearSession(); location.href = '/account/'; return; }
        if (!r.ok) return opts.onError && opts.onError(r.body.error) ? reset() : fail(F.err(r.body.error));
        var b = r.body;
        if (F.pay) F.pay.rememberKind('once');
        // Real orders carry key_id + order_id for Razorpay Checkout. The local demo provider returns a checkout_url instead.
        var real = typeof b.key_id === 'string' && /^rzp_(test|live)_[A-Za-z0-9]{6,40}$/.test(b.key_id) && typeof b.order_id === 'string' && /^order_[A-Za-z0-9]{6,40}$/.test(b.order_id) && Number.isInteger(b.amount_minor) && b.amount_minor > 0;
        if (!real) {
          if (F.checkoutUrlOk(b.checkout_url)) { location.href = b.checkout_url; return; }
          return fail('Checkout could not be opened. Please try again or email us.');
        }
        openPopup(kind, btn, msg, source, opts, { key: b.key_id, order_id: b.order_id, amount: b.amount_minor, currency: 'INR' }, 'One-time report', fail, reset);
      }).catch(function () { fail(F.err('network_error')); });
      return;
    }
    F.trackEvent('flow_subscribe_clicked', source);
    F.call('POST', '/flow/checkout', withBilling({ interval: kind === 'year' ? 'annual' : 'monthly', currency: 'INR' }, opts)).then(function (r) {
      if (r.status === 401) { F.clearSession(); location.href = '/account/'; return; }
      if (!r.ok) return opts.onError && opts.onError(r.body.error) ? reset() : fail(F.err(r.body.error));
      if (F.pay) F.pay.rememberKind(kind);
      try { if (typeof r.body.credit_minor === 'number' && r.body.credit_minor > 0) sessionStorage.setItem('juro_upgrade_refund', '1'); else sessionStorage.removeItem('juro_upgrade_refund'); } catch (e) {}
      var sb = r.body;
      // Pop-up Checkout keeps the buyer on our site. Without key_id + subscription_id (demo provider), fall back to the hosted page.
      if (typeof sb.key_id === 'string' && /^rzp_(test|live)_[A-Za-z0-9]{6,40}$/.test(sb.key_id) && typeof sb.provider_subscription_id === 'string' && /^sub_[A-Za-z0-9]{6,40}$/.test(sb.provider_subscription_id)) {
        return openPopup(kind, btn, msg, source, opts, { key: sb.key_id, subscription_id: sb.provider_subscription_id }, kind === 'year' ? 'Yearly monitoring' : 'Monthly monitoring', fail, reset);
      }
      if (!F.checkoutUrlOk(r.body.checkout_url)) return fail('Checkout could not be opened. Please try again or email us.');
      location.href = r.body.checkout_url;
    }).catch(function () { fail(F.err('network_error')); });
  };
})();
