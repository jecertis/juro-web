// /account/ : magic-link exchange, login form, dashboard with locked actions.
(function () {
  var F = window.JuroFlow;
  var $ = function (id) { return document.getElementById(id); };
  var NAMES = { dpdp: 'DPDP', soc2: 'SOC 2' };
  var dash = $('dash'), login = $('login');

  function paywall(fw) { location.href = '/account/pricing.html?product=' + encodeURIComponent(fw || 'both'); }

  function showLogin(note) {
    dash.hidden = true; login.hidden = false;
    if (note) { $('lmsg').textContent = ''; $('lmsg').appendChild(F.el('div', 'err', note)); }
  }

  $('loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    F.call('POST', '/flow/login', { email: $('lemail').value }).then(function () {
      $('lmsg').textContent = '';
      $('lmsg').appendChild(F.el('div', 'ok', 'If that email has a login, a link is on its way. Check your inbox.'));
      if (F.isLocal()) {
        var p = F.el('p', 'muted', 'Local demo: open the ');
        var a = F.el('a', null, 'dev mailbox'); a.href = F.apiRoot() + '/dev/mailbox'; a.target = '_blank';
        p.appendChild(a); p.appendChild(document.createTextNode('.'));
        $('lmsg').appendChild(p);
      }
    });
  });

  function fmtDate(s) { return s ? s.slice(0, 10) : ''; }

  var PLANS = [], freeUser = false;
  var CUR = { dpdp: 'INR', soc2: 'USD', both: 'INR' };
  function planFor(product) { return PLANS.filter(function (p) { return p.product === product; })[0]; }
  function optFor(product) {
    var p = planFor(product);
    if (!p) return null;
    return p.options.filter(function (o) { return o.interval === 'monthly' && o.currency === CUR[product]; })[0] || null;
  }

  function checkout(product, btn) {
    btn.disabled = true; var old = btn.textContent; btn.textContent = 'Opening checkout...';
    F.call('POST', '/flow/checkout', { product: product, interval: 'monthly', currency: CUR[product] }).then(function (r) {
      if (r.status === 401) { F.clearSession(); location.href = '/account/'; return; }
      if (!r.ok) { btn.disabled = false; btn.textContent = old; alert(F.err(r.body.error)); return; }
      try { if (typeof r.body.credit_minor === 'number' && r.body.credit_minor > 0) sessionStorage.setItem('juro_upgrade_refund', '1'); else sessionStorage.removeItem('juro_upgrade_refund'); } catch (e) {}
      location.href = r.body.checkout_url;
    });
  }

  function counts(findings) {
    var order = ['critical', 'high', 'medium', 'low'], c = {};
    findings.forEach(function (f) { c[f.sev] = (c[f.sev] || 0) + 1; });
    var parts = order.filter(function (k) { return c[k]; }).map(function (k) { return c[k] + ' ' + k; });
    Object.keys(c).forEach(function (k) { if (order.indexOf(k) === -1) parts.push(c[k] + ' ' + k); });
    return findings.length + (findings.length === 1 ? ' issue: ' : ' issues: ') + parts.join(', ');
  }

  // Text with `code` spans -> text nodes plus <code>; never innerHTML.
  function codeText(str) {
    var frag = document.createDocumentFragment();
    String(str).split('`').forEach(function (part, i) {
      if (!part) return;
      if (i % 2) frag.appendChild(F.el('code', 'mono', part)); else frag.appendChild(document.createTextNode(part));
    });
    return frag;
  }

  function findingNode(f, entitled, fw) {
    var d = F.el('div', 'finding');
    var top = F.el('div', 'ftop');
    top.appendChild(F.el('span', 'sev ' + f.sev, f.sev));
    top.appendChild(F.el('b', null, f.title));
    d.appendChild(top);
    var tt = String(f.title).trim().toLowerCase().replace(/(\.\.\.|\u2026)$/, ''), dd = String(f.desc || '').trim().toLowerCase();
    if (dd && dd.indexOf(tt) !== 0 && tt.indexOf(dd) !== 0) d.appendChild(F.el('div', 'muted', f.desc));
    if (typeof f.remediation === 'string') {
      var fx = F.el('div', 'fix'); fx.appendChild(F.el('b', null, 'How to fix: ')); fx.appendChild(codeText(f.remediation)); d.appendChild(fx);
    } else if (!entitled) {
      var q = F.el('div', 'quiet', '🔒 ');
      var la = F.el('a', null, 'How to fix this is included in a plan');
      la.href = '/account/pricing.html?product=' + encodeURIComponent(fw) + '#plan-' + encodeURIComponent(fw);
      la.addEventListener('click', function () { F.trackEvent('flow_compare_plans_clicked', 'finding'); });
      q.appendChild(la); d.appendChild(q);
    }
    if (f.rule) d.setAttribute('data-rule', f.rule);
    return d;
  }

  function offerCard(fw, n) {
    var o = optFor(fw), p = planFor(fw);
    var c = F.el('section', 'offer');
    c.setAttribute('aria-labelledby', 'offer-' + fw);
    var h = F.el('h2', null, n ? 'Fix these ' + n + (n === 1 ? ' issue' : ' issues') + ' and prove it' : 'Keep ' + NAMES[fw] + ' checks running and prove it');
    h.id = 'offer-' + fw;
    c.appendChild(h);
    var ul = F.el('ul');
    [n ? 'Fix guidance for ' + (n === 1 ? 'this issue' : 'these ' + n + ' issues') : 'Fix guidance if a check fails',
     'Re-scan up to 10 times a month to show they are fixed',
     'A signed report you can send to buyers'].forEach(function (t) { ul.appendChild(F.el('li', null, t)); });
    c.appendChild(ul);
    if (o) {
      var pr = F.el('div', 'price');
      if (o.struck_minor && o.founding) pr.appendChild(F.el('s', null, F.money(o.struck_minor, o.currency)));
      pr.appendChild(document.createTextNode(F.money(o.base_minor, o.currency)));
      pr.appendChild(F.el('small', null, ' / month' + (o.plus_gst ? ' + GST' : '')));
      c.appendChild(pr);
      if (o.founding && p) c.appendChild(F.el('div', 'seats', p.founding_seats_left + ' of 50 founding places open'));
    }
    var acts = F.el('div', 'acts');
    var b = F.el('button', 'btn yellow', 'Subscribe to ' + NAMES[fw]); b.type = 'button';
    if (!o) b.disabled = true;
    b.addEventListener('click', function () { F.trackEvent('flow_subscribe_clicked', fw + ':dashboard'); checkout(fw, b); });
    acts.appendChild(b);
    var a = F.el('a', null, 'Compare plans'); a.href = '/account/pricing.html?product=' + encodeURIComponent(fw);
    a.addEventListener('click', function () { F.trackEvent('flow_compare_plans_clicked'); });
    acts.appendChild(a);
    c.appendChild(acts);
    if (freeUser) c.appendChild(F.el('p', 'muted', 'Free means 3 logins per domain and 1 free scan, shared by everyone on your domain. More scans come with a plan.'));
    return c;
  }

  function scanCard(s, entitled, me) {
    var wrap = F.el('div');
    var c = F.el('div', 'card');
    var row = F.el('div', 'row');
    var l = F.el('div');
    l.appendChild(F.el('h2', null, NAMES[s.framework] + ' scan'));
    l.appendChild(F.el('div', 'muted', 'Last run ' + s.scanned_at + ' UTC (' + (s.kind === 'free' ? 'free run' : 're-scan') + ')'));
    if (s.demo) l.appendChild(F.el('span', 'demo-chip', 'DEMO RESULT, NOT A REAL SCAN'));
    row.appendChild(l);
    var sc = F.el('div', 'score');
    if (s.score) {
      sc.textContent = s.score.value;
      sc.appendChild(F.el('small', null, ' / ' + s.score.of + (s.score.kind === 'signals' ? ' signals observed' : ' posture score')));
    } else sc.textContent = 'n/a';
    row.appendChild(sc);
    c.appendChild(row);
    if (s.findings.length) c.appendChild(F.el('p', 'sumline', counts(s.findings)));
    c.appendChild(F.el('h3', null, s.findings.length ? 'What is wrong' : 'No gaps found in this scan'));
    s.findings.forEach(function (f) { c.appendChild(findingNode(f, entitled, me && me.entitlement && me.entitlement.active ? 'both' : s.framework)); });
    wrap.appendChild(c);

    if (!entitled) { wrap.appendChild(offerCard(s.framework, s.findings.length)); return wrap; }

    var act = F.el('div', 'actions');
    var rs = F.el('button', 'btn yellow', 'Re-scan now'); rs.type = 'button';
    rs.addEventListener('click', function () {
      rs.disabled = true; rs.textContent = 'Scanning...';
      F.call('POST', '/flow/rescan', { framework: s.framework }).then(function (r) {
        if (r.status === 402) return paywall(s.framework);
        if (!r.ok) { rs.disabled = false; rs.textContent = 'Re-scan now'; return alert(F.err(r.body.error)); }
        var ch = r.body.changes;
        if (ch) sessionStorage.setItem('juro_changes_' + s.framework, JSON.stringify(ch));
        load();
      });
    });
    var rp = F.el('button', 'btn ghost', 'Download signed report'); rp.type = 'button';
    rp.addEventListener('click', function () {
      fetch(F.api + '/flow/report?framework=' + s.framework, { headers: { Authorization: 'Bearer ' + F.session() } })
        .then(function (r) { if (r.status === 402) { paywall(s.framework); throw 0; } return r.blob(); })
        .then(function (b) { var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'juro-report-' + me.domain + '-' + s.framework + '.json'; a.click(); })
        .catch(function () {});
    });
    act.appendChild(rs); act.appendChild(rp);
    c.appendChild(act);
    c.appendChild(F.el('p', 'muted', 'Re-scans used: ' + me.rescans.used + ' of ' + me.rescans.limit + ' in the last 30 days. Local demo reports carry a sha256 digest and are marked unsigned.'));
    var chg = sessionStorage.getItem('juro_changes_' + s.framework);
    if (chg) {
      var ch2 = JSON.parse(chg);
      c.appendChild(F.el('div', 'ok', 'Change since last scan: score ' + ch2.score_from + ' to ' + ch2.score_to + '. Resolved: ' + (ch2.resolved_findings.join(', ') || 'none') + '. New: ' + (ch2.new_findings.join(', ') || 'none') + '.'));
    }
    return wrap;
  }

  function emptyCard(fw, entitled, me) {
    var c = F.el('div', 'card');
    c.appendChild(F.el('h2', null, NAMES[fw] + ' scan'));
    if (!entitled) {
      var p = F.el('p', null, 'Add ' + NAMES[fw] + ' with the DPDP + SOC 2 plan. ');
      var a = F.el('a', null, 'See plans'); a.href = '/account/pricing.html?product=both';
      p.appendChild(a);
      c.appendChild(p);
      return c;
    }
    c.appendChild(F.el('p', 'muted', 'No scan yet for this framework.'));
    var b = F.el('button', 'btn yellow', 'Run first ' + NAMES[fw] + ' scan'); b.type = 'button';
    b.addEventListener('click', function () {
      b.disabled = true; b.textContent = 'Scanning...';
      F.call('POST', '/flow/rescan', { framework: fw }).then(function (r) { if (!r.ok) alert(F.err(r.body.error)); load(); });
    });
    c.appendChild(b);
    return c;
  }

  function render(me) {
    login.hidden = true; dash.hidden = false; dash.textContent = '';
    var q = new URLSearchParams(location.search).get('checkout');
    if (q === 'success' || q === 'failed') F.trackEvent('flow_checkout_returned', q);
    F.trackEvent('flow_dashboard_viewed', me.entitlement && me.entitlement.active ? 'paid' : 'free');
    if (q === 'success') {
      var upgraded = false;
      try { upgraded = sessionStorage.getItem('juro_upgrade_refund') === '1'; sessionStorage.removeItem('juro_upgrade_refund'); } catch (e) {}
      dash.appendChild(F.el('div', 'ok', 'Payment received (test). Your plan is active: how to fix each issue, re-scans and the signed report are open.' + (upgraded ? ' The unused days of your old plan are being refunded to your card.' : '')));
    }
    if (q === 'failed') dash.appendChild(F.el('div', 'err', 'The test payment failed. Nothing was charged and nothing was unlocked.'));
    var h = F.el('div', 'row');
    var t = F.el('div'); t.appendChild(F.el('h1', null, me.domain)); t.appendChild(F.el('div', 'muted', 'Logged in as ' + me.email));
    h.appendChild(t);
    var out = F.el('button', 'btn ghost', 'Log out'); out.type = 'button';
    out.addEventListener('click', function () { F.call('POST', '/flow/logout').then(function () { F.clearSession(); location.href = '/account/'; }); });
    h.appendChild(out); dash.appendChild(h);

    var e = me.entitlement;
    freeUser = !e.active;
    if (e.active) {
      var ec = F.el('div', 'card');
      ec.appendChild(F.el('b', null, 'Plan: ' + (e.product === 'both' ? 'DPDP + SOC 2' : NAMES[e.product]) + ' (' + e.interval + ')'));
      if (typeof e.amount_minor === 'number') ec.appendChild(F.el('div', null, F.money(e.amount_minor, e.currency) + (e.interval === 'annual' ? ' a year' : ' a month') + (e.currency === 'INR' ? ' incl. GST' : '') + (e.founding === true ? ', founding price' : '')));
      ec.appendChild(F.el('div', 'muted', e.cancelled ? 'Cancelled. Access continues until ' + fmtDate(e.period_end) + '.' : 'Active. Renews around ' + fmtDate(e.period_end) + '.'));
      if (!e.cancelled) {
        var cb = F.el('button', 'btn ghost', 'Cancel plan'); cb.type = 'button'; cb.style.marginTop = '10px';
        cb.addEventListener('click', function () {
          if (!confirm('Cancel? You keep access until ' + fmtDate(e.period_end) + '.')) return;
          F.call('POST', '/flow/cancel').then(function () { load(); });
        });
        ec.appendChild(cb);
      }
      dash.appendChild(ec);
    }

    ['dpdp', 'soc2'].forEach(function (fw) {
      var s = me.scans.filter(function (x) { return x.framework === fw; })[0];
      var ent = e.frameworks.indexOf(fw) !== -1;
      if (s) dash.appendChild(scanCard(s, ent, me));
      else dash.appendChild(emptyCard(fw, ent, me));
    });

    if (me.history.length) {
      var hc = F.el('div', 'card'); hc.appendChild(F.el('h2', null, 'History'));
      me.history.forEach(function (x) { hc.appendChild(F.el('div', 'mono', x.scanned_at + '  ' + NAMES[x.framework] + '  ' + (x.kind) + '  score ' + (x.score ? x.score.value + '/' + x.score.of : 'n/a'))); });
      dash.appendChild(hc);
    }
    dash.appendChild(F.el('p', 'muted', 'Findings are public-footprint posture gaps to review. They are not an attestation, audit opinion or legal conclusion.'));
  }

  function load() {
    Promise.all([F.call('GET', '/flow/me'), F.call('GET', '/flow/pricing').catch(function () { return { body: {} }; })]).then(function (rs) {
      var r = rs[0];
      if (r.status === 401) { F.clearSession(); return showLogin(); }
      PLANS = (rs[1].body && rs[1].body.plans) || [];
      render(r.body);
    }).catch(function () { showLogin('Could not reach the server.'); });
  }

  var token = new URLSearchParams(location.search).get('token');
  if (token) {
    F.call('POST', '/flow/session', { token: token }).then(function (r) {
      history.replaceState(null, '', '/account/');
      if (!r.ok) return showLogin('That login link has expired or was already used. Request a new one below.');
      F.setSession(r.body.session_token); F.initNav(); load();
    });
  } else if (F.session()) load();
  else showLogin();
})();
