// /account/pricing.html : real founding seats, honest strikeout, subscribe via checkout.
(function () {
  var F = window.JuroFlow;
  var $ = function (id) { return document.getElementById(id); };
  var LABEL = { soc2: 'SOC 2', dpdp: 'DPDP', both: 'DPDP + SOC 2' };
  var BLURB = { soc2: 'Ten public-footprint readiness signals mapped to Trust Services Criteria.', dpdp: 'Consent, trackers and notice signals under the DPDP Act.', both: 'Both scans on one domain.' };
  var BTN = { soc2: 'Subscribe to SOC 2', dpdp: 'Subscribe to DPDP', both: 'Subscribe to both' };
  var interval = 'monthly', plans = [], want = new URLSearchParams(location.search).get('product');
  // Both must be true: the site flag AND the API's upgrades_enabled (set after /flow/pricing loads).
  var UPGRADES = false, otpNotice = '', contactEmail = 'help@jurocompliant.com';
  var bothCur = 'INR', mine = null, active = null, activeEnt = null, upgradeCredit = null;

  function opt(p, cur) { return p.options.filter(function (o) { return o.interval === interval && o.currency === cur; })[0]; }

  function draw() {
    var root = $('plans'); root.textContent = '';
    plans.forEach(function (p) {
      var curs = p.options.map(function (x) { return x.currency; }).filter(function (c, i, a) { return a.indexOf(c) === i; });
      if (p.product === 'both' && curs.indexOf(bothCur) === -1 && curs.length) bothCur = curs[0];
      var cur = p.product === 'both' ? bothCur : (p.options[0] || {}).currency;
      var o = opt(p, cur);
      var hl = mine ? mine === p.product : p.product === 'dpdp';
      var card = F.el('div', 'plan' + (hl ? ' hl' : ''));
      card.id = 'plan-' + p.product; card.tabIndex = -1;
      if (hl && mine && active !== p.product) card.appendChild(F.el('span', 'match', 'Matches your scan'));
      card.appendChild(F.el('h3', null, LABEL[p.product]));
      card.appendChild(F.el('div', 'muted blurb', BLURB[p.product]));
      if (active === p.product) {
        var cur2 = F.el('div', 'seats', 'Your current plan');
        card.appendChild(cur2);
        if (typeof activeEnt.amount_minor === 'number') {
          var amt = F.money(activeEnt.amount_minor, activeEnt.currency);
          card.appendChild(F.el('div', 'price', ''));
          var pl = card.lastChild; pl.appendChild(document.createTextNode(amt)); pl.appendChild(F.el('small', null, '\u00A0/\u00A0' + (activeEnt.interval === 'annual' ? 'year' : 'month') + (activeEnt.currency === 'INR' ? '\u00A0incl.\u00A0GST' : '')));
          if (activeEnt.founding === true) card.appendChild(F.el('div', 'muted', 'Founding price.'));
        }
        card.appendChild(F.el('div', 'muted', 'Billed ' + (activeEnt.interval === 'annual' ? 'yearly' : 'monthly') + (activeEnt.period_end ? '. ' + (activeEnt.cancelled ? 'Access until ' : 'Renews around ') + activeEnt.period_end.slice(0, 10) + '.' : '.')));
        var ul0 = F.el('ul');
        ['How to fix each issue', '1 domain', 'Up to 10 re-scans a month', 'Signed report monthly and on demand', 'History and change alerts'].forEach(function (t) { ul0.appendChild(F.el('li', null, t)); });
        card.appendChild(ul0);
        var dl = F.el('a', 'btn ghost', 'Go to dashboard'); dl.href = '/account/'; dl.style.marginTop = 'auto';
        card.appendChild(dl); root.appendChild(card); return;
      }
      var pr = F.el('div', 'price');
      if (!o) {
        pr.textContent = p.contact_only ? 'Set up by email' : 'Not available';
        card.appendChild(pr);
        if (!p.contact_only) card.appendChild(F.el('p', 'muted', 'This combination is not on sale yet. Email ' + contactEmail + '.'));
      } else {
        // A struck price appears only when it is a real list price AND the founding price is charged.
        if (o.struck_minor) pr.appendChild(F.el('s', null, F.money(o.struck_minor, cur)));
        pr.appendChild(document.createTextNode(F.money(o.base_minor, cur)));
        pr.appendChild(F.el('small', null, '\u00A0/\u00A0' + (interval === 'monthly' ? 'month' : 'year') + (o.plus_gst || cur === 'INR' ? '\u00A0+\u00A0GST' : '')));
        card.appendChild(pr);
        if (interval === 'monthly') {
          card.appendChild(F.el('div', 'seats', o.founding
            ? 'Founding price. ' + p.founding_seats_left + ' of 50 founding places open.'
            : (p.founding_seats_left > 0
              ? 'Founding price is for first-time customers. This is the list price.'
              : 'Founding places are sold out. This is the list price.')));
        } else card.appendChild(F.el('div', 'seats', 'Two months free against the monthly price.'));
      }
      if (p.product === 'both' && curs.length > 1) {
        var lab = F.el('label', 'curwrap', 'Currency ');
        var sel = F.el('select', 'cur');
        sel.setAttribute('aria-label', 'Currency for the DPDP + SOC 2 plan');
        curs.forEach(function (c) { var op = F.el('option', null, c); op.value = c; if (c === bothCur) op.selected = true; sel.appendChild(op); });
        sel.addEventListener('change', function () { bothCur = sel.value; F.trackEvent('flow_currency_changed', sel.value); draw(); });
        lab.appendChild(sel); card.appendChild(lab);
      }
      var ul = F.el('ul');
      ['How to fix each issue', '1 domain', 'Up to 10 re-scans a month', 'Signed report monthly and on demand', 'History and change alerts'].forEach(function (t) { ul.appendChild(F.el('li', null, t)); });
      card.appendChild(ul);
      if (p.contact_only) {
        // Nothing is sold self-serve for this product: show "Email us" instead of a price or checkout.
        card.appendChild(F.el('p', 'muted', 'This plan is not on card checkout yet. Email us and we will set it up.'));
        var ce = F.el('a', 'btn ghost', 'Email us'); ce.style.marginTop = 'auto';
        ce.href = 'mailto:' + contactEmail + '?subject=' + encodeURIComponent(LABEL[p.product] + ' plan');
        ce.addEventListener('click', function () { F.trackEvent('flow_contact_only_clicked', p.product); });
        card.appendChild(ce); root.appendChild(card); return;
      }
      if (active && active !== p.product && p.product !== 'both') {
        card.appendChild(F.el('p', 'muted', active === 'both' ? 'Included in your DPDP + SOC 2 plan.' : (UPGRADES ? 'To add ' + LABEL[p.product] + ', upgrade to both.' : 'To add ' + LABEL[p.product] + ', email ' + contactEmail + '.')));
        root.appendChild(card); return;
      }
      var upg = active && p.product === 'both' && active !== 'both';
      if (upg && !UPGRADES) {
        // Mid-term upgrades stay off until a CA approves the GST credit-note format.
        card.appendChild(F.el('p', 'muted', 'Plan changes are handled by email for now. Write to ' + contactEmail + ' and we will switch you.'));
        root.appendChild(card); return;
      }
      if (cur === 'USD') {
        // INR checkout only until Razorpay approves international payments.
        card.appendChild(F.el('p', 'muted', 'Card checkout in USD is not open yet. Email us and we will set it up.'));
        var em = F.el('a', 'btn ghost', 'Email us'); em.style.marginTop = 'auto';
        em.href = 'mailto:' + contactEmail + '?subject=' + encodeURIComponent(LABEL[p.product] + ' plan in USD');
        em.addEventListener('click', function () { F.trackEvent('flow_usd_email_clicked', p.product); });
        card.appendChild(em); root.appendChild(card); return;
      }
      if (o && o.renewal_needs_otp && otpNotice) card.appendChild(F.el('p', 'muted otp', otpNotice));
      var b = F.el('button', 'btn yellow', upg ? 'Upgrade to both' : BTN[p.product]); b.type = 'button'; b.style.marginTop = 'auto';
      if (!o) b.disabled = true;
      b.addEventListener('click', function () {
        if (p.product === 'both' && active && active !== 'both') F.trackEvent('flow_upgrade_clicked', 'both');
        else F.trackEvent('flow_subscribe_clicked', p.product + ':pricing');
        subscribe(p.product, cur, b);
      });
      card.appendChild(b);
      if (upg) {
        var uc = upgradeCredit, txt = 'Replaces your current plan today.';
        if (uc && typeof uc.amount_minor === 'number' && uc.amount_minor > 0) txt += ' We refund the unused days, about ' + F.money(uc.amount_minor, uc.currency) + ', to the card you paid with.';
        card.appendChild(F.el('p', 'muted', txt));
      }
      root.appendChild(card);
    });
  }

  function subscribe(product, cur, btn) {
    $('pmsg').textContent = '';
    if (!F.session()) { location.href = '/start/?type=' + (product === 'soc2' ? 'soc2' : 'dpdp'); return; }
    var oldLabel = btn.textContent; btn.disabled = true; btn.textContent = 'Opening checkout...';
    F.call('POST', '/flow/checkout', { product: product, interval: interval, currency: cur }).then(function (r) {
      if (r.status === 401) { F.clearSession(); location.href = '/account/'; return; }
      if (!r.ok) { btn.disabled = false; btn.textContent = (active && product === 'both' && active !== 'both') ? 'Upgrade to both' : BTN[product]; $('pmsg').appendChild(F.el('div', 'err', F.err(r.body.error))); return; }
      try { if (typeof r.body.credit_minor === 'number' && r.body.credit_minor > 0) sessionStorage.setItem('juro_upgrade_refund', '1'); else sessionStorage.removeItem('juro_upgrade_refund'); } catch (e) {}
      if (!F.checkoutUrlOk(r.body.checkout_url)) { btn.disabled = false; btn.textContent = oldLabel; $('pmsg').appendChild(F.el('div', 'err', 'Checkout could not be opened. Please try again or email us.')); return; }
      location.href = r.body.checkout_url;
    });
  }

  function setInterval_(i) { interval = i; $('tm').setAttribute('aria-pressed', i === 'monthly'); $('ty').setAttribute('aria-pressed', i === 'annual'); draw(); }
  $('tm').addEventListener('click', function () { F.trackEvent('flow_interval_changed', 'monthly'); setInterval_('monthly'); });
  $('ty').addEventListener('click', function () { F.trackEvent('flow_interval_changed', 'annual'); setInterval_('annual'); });

  var scanFw = null;
  function drawServices() {
    var root = $('services'); root.textContent = '';
    var h = F.el('h2', null, 'Want us to do the work with you?'); h.id = 'svc-h';
    root.appendChild(h);
    root.appendChild(F.el('p', 'lede', 'A plan keeps scanning. If you want help closing the gaps, tell us what you need and we will set up a call. Nothing is charged online.'));
    root.appendChild(F.serviceRows(scanFw, !!scanFw));
    var a = F.el('a', 'btn yellow', 'Talk to us about a full assessment');
    a.href = '/account/?enquiry=' + F.serviceFor(scanFw);
    root.appendChild(a);
  }
  drawServices();

  var meP = F.session() ? F.call('GET', '/flow/me').then(function (r) {
    if (!r.ok) return;
    var e = r.body.entitlement || {};
    if (!e.active) $('freeNote').hidden = false;
    if (e.active) { mine = e.product; active = e.product; activeEnt = e; upgradeCredit = r.body.upgrade_credit || null; }
    else if (want === 'dpdp' || want === 'soc2') mine = want;
    else if (r.body.scans && r.body.scans.length) mine = r.body.scans[0].framework;
    var best = null;
    (r.body.scans || []).forEach(function (x) { if (!best || String(x.scanned_at) > String(best.scanned_at)) best = x; });
    if (best) { scanFw = best.framework; drawServices(); }
  }).catch(function () {}) : Promise.resolve();
  Promise.all([F.call('GET', '/flow/pricing'), meP]).then(function (rs) {
    var r = rs[0];
    plans = r.body.plans || [];
    UPGRADES = window.JURO_FLOW_UPGRADES === true && r.body.upgrades_enabled === true;
    otpNotice = typeof r.body.renewal_otp_notice === 'string' ? r.body.renewal_otp_notice : '';
    if (typeof r.body.contact_email === 'string' && F.emailOk(r.body.contact_email)) contactEmail = r.body.contact_email;
    if (r.body.returning_customer && !active) $('retMsg').appendChild(F.el('div', 'note', 'Welcome back. Founding prices are for first-time customers, so your plan is at the list price.'));
    draw();
    var target = location.hash && document.getElementById(location.hash.slice(1));
    if (target && target.classList.contains('plan')) { target.scrollIntoView({ block: 'center' }); target.focus({ preventScroll: true }); }
  })
    .catch(function () { $('pmsg').appendChild(F.el('div', 'err', 'Could not load pricing.')); });
})();
