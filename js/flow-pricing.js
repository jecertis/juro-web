// /account/pricing.html : real founding seats, honest strikeout, subscribe via checkout.
(function () {
  var F = window.JuroFlow;
  var $ = function (id) { return document.getElementById(id); };
  var LABEL = { soc2: 'SOC 2', dpdp: 'DPDP', both: 'DPDP + SOC 2' };
  var BLURB = { soc2: 'Ten public-footprint readiness signals mapped to Trust Services Criteria.', dpdp: 'Consent, trackers and notice signals under the DPDP Act.', both: 'Both scans on one domain.' };
  var interval = 'monthly', plans = [], want = new URLSearchParams(location.search).get('product');
  var bothCur = $('bothCur');

  function opt(p, cur) { return p.options.filter(function (o) { return o.interval === interval && o.currency === cur; })[0]; }

  function draw() {
    var root = $('plans'); root.textContent = '';
    plans.forEach(function (p) {
      var cur = p.product === 'both' ? bothCur.value : (p.options[0] || {}).currency;
      var o = opt(p, cur);
      var card = F.el('div', 'plan' + (want === p.product ? ' hl' : ''));
      card.appendChild(F.el('h3', null, LABEL[p.product]));
      card.appendChild(F.el('div', 'muted', BLURB[p.product]));
      var pr = F.el('div', 'price');
      if (!o) {
        pr.textContent = 'Not available';
        card.appendChild(pr);
        card.appendChild(F.el('p', 'muted', 'This combination is not on sale yet. Email help@jurocompliant.com.'));
      } else {
        // A struck price appears only when it is a real list price AND the founding price is charged.
        if (o.struck_minor) pr.appendChild(F.el('s', null, F.money(o.struck_minor, cur)));
        pr.appendChild(document.createTextNode(F.money(o.base_minor, cur)));
        pr.appendChild(F.el('small', null, (interval === 'monthly' ? ' / month' : ' / year') + (o.plus_gst ? ' + GST' : '')));
        card.appendChild(pr);
        if (interval === 'monthly') {
          card.appendChild(F.el('div', 'seats', o.founding
            ? 'Founding price. ' + p.founding_seats_left + ' of 50 founding seats left.'
            : 'Founding seats are sold out. This is the list price.'));
        } else card.appendChild(F.el('div', 'seats', 'Two months free against the monthly price.'));
      }
      var ul = F.el('ul');
      ['1 domain', 'Up to 10 re-scans a month', 'Signed report monthly and on demand', 'History and change alerts', 'What to fix guidance'].forEach(function (t) { ul.appendChild(F.el('li', null, t)); });
      card.appendChild(ul);
      var b = F.el('button', 'btn yellow', 'Subscribe'); b.type = 'button'; b.style.marginTop = 'auto';
      if (!o) b.disabled = true;
      b.addEventListener('click', function () { subscribe(p.product, cur, b); });
      card.appendChild(b);
      root.appendChild(card);
    });
  }

  function subscribe(product, cur, btn) {
    $('pmsg').textContent = '';
    if (!F.session()) { location.href = '/start/?type=' + (product === 'soc2' ? 'soc2' : 'dpdp'); return; }
    btn.disabled = true; btn.textContent = 'Opening checkout...';
    F.call('POST', '/flow/checkout', { product: product, interval: interval, currency: cur }).then(function (r) {
      if (r.status === 401) { F.clearSession(); location.href = '/account/'; return; }
      if (!r.ok) { btn.disabled = false; btn.textContent = 'Subscribe'; $('pmsg').appendChild(F.el('div', 'err', F.err(r.body.error))); return; }
      location.href = r.body.checkout_url;
    });
  }

  function setInterval_(i) { interval = i; $('tm').setAttribute('aria-pressed', i === 'monthly'); $('ty').setAttribute('aria-pressed', i === 'annual'); draw(); }
  $('tm').addEventListener('click', function () { setInterval_('monthly'); });
  $('ty').addEventListener('click', function () { setInterval_('annual'); });
  bothCur.addEventListener('change', draw);

  F.call('GET', '/flow/pricing').then(function (r) {
    plans = r.body.plans || [];
    if (r.body.returning_customer) $('retMsg').appendChild(F.el('div', 'note', 'Welcome back. Founding prices are for first-time customers, so your plan is at the list price.'));
    draw();
  })
    .catch(function () { $('pmsg').appendChild(F.el('div', 'err', 'Could not load pricing.')); });
})();
