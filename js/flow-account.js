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

  function findingNode(f, fw) {
    var d = F.el('div', 'finding');
    var top = F.el('div');
    top.appendChild(F.el('span', 'sev ' + f.sev, f.sev));
    top.appendChild(F.el('b', null, f.title));
    d.appendChild(top);
    d.appendChild(F.el('div', 'muted mono', f.rule));
    if (f.desc) d.appendChild(F.el('div', 'muted', f.desc));
    if (typeof f.remediation === 'string') {
      var fx = F.el('div', 'fix'); fx.appendChild(F.el('b', null, 'What to fix: ')); fx.appendChild(document.createTextNode(f.remediation)); d.appendChild(fx);
    } else {
      var lr = F.el('div', 'lockrow');
      var b = F.el('button', 'btn lock', '🔒 What to fix: unlock'); b.type = 'button';
      b.addEventListener('click', function () { paywall(fw); });
      lr.appendChild(b); d.appendChild(lr);
    }
    return d;
  }

  function scanCard(s, entitled, me) {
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
    c.appendChild(F.el('h3', null, s.findings.length ? 'What is wrong (' + s.findings.length + ')' : 'No gaps found in this scan'));
    s.findings.forEach(function (f) { c.appendChild(findingNode(f, s.framework)); });

    var act = F.el('div', 'actions');
    var rs = F.el('button', 'btn' + (entitled ? ' yellow' : ' lock'), entitled ? 'Re-scan now' : '🔒 Re-scan: unlock'); rs.type = 'button';
    rs.addEventListener('click', function () {
      if (!entitled) return paywall(s.framework);
      rs.disabled = true; rs.textContent = 'Scanning...';
      F.call('POST', '/flow/rescan', { framework: s.framework }).then(function (r) {
        if (r.status === 402) return paywall(s.framework);
        if (!r.ok) { rs.disabled = false; rs.textContent = 'Re-scan now'; return alert(F.err(r.body.error)); }
        var ch = r.body.changes;
        if (ch) sessionStorage.setItem('juro_changes_' + s.framework, JSON.stringify(ch));
        load();
      });
    });
    var rp = F.el('button', 'btn' + (entitled ? ' ghost' : ' lock'), entitled ? 'Download signed report' : '🔒 Signed report: unlock'); rp.type = 'button';
    rp.addEventListener('click', function () {
      if (!entitled) return paywall(s.framework);
      fetch(F.api + '/flow/report?framework=' + s.framework, { headers: { Authorization: 'Bearer ' + F.session() } })
        .then(function (r) { if (r.status === 402) { paywall(s.framework); throw 0; } return r.blob(); })
        .then(function (b) { var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'juro-report-' + me.domain + '-' + s.framework + '.json'; a.click(); })
        .catch(function () {});
    });
    act.appendChild(rs); act.appendChild(rp);
    c.appendChild(act);
    if (entitled) c.appendChild(F.el('p', 'muted', 'Re-scans used: ' + me.rescans.used + ' of ' + me.rescans.limit + ' in the last 30 days. Local demo reports carry a sha256 digest and are marked unsigned.'));
    var chg = sessionStorage.getItem('juro_changes_' + s.framework);
    if (chg && entitled) {
      var ch2 = JSON.parse(chg);
      var n = F.el('div', 'ok', 'Change since last scan: score ' + ch2.score_from + ' to ' + ch2.score_to + '. Resolved: ' + (ch2.resolved_findings.join(', ') || 'none') + '. New: ' + (ch2.new_findings.join(', ') || 'none') + '.');
      c.appendChild(n);
    }
    return c;
  }

  function emptyCard(fw, entitled, me) {
    var c = F.el('div', 'card');
    c.appendChild(F.el('h2', null, NAMES[fw] + ' scan'));
    c.appendChild(F.el('p', 'muted', 'No scan yet for this framework.'));
    var b = F.el('button', 'btn' + (entitled ? ' yellow' : ' lock'), entitled ? 'Run first ' + NAMES[fw] + ' scan' : '🔒 Unlock ' + NAMES[fw] + ' scan'); b.type = 'button';
    b.addEventListener('click', function () {
      if (!entitled) return paywall(fw);
      b.disabled = true; b.textContent = 'Scanning...';
      F.call('POST', '/flow/rescan', { framework: fw }).then(function (r) { if (!r.ok) alert(F.err(r.body.error)); load(); });
    });
    c.appendChild(b);
    return c;
  }

  function render(me) {
    login.hidden = true; dash.hidden = false; dash.textContent = '';
    var q = new URLSearchParams(location.search).get('checkout');
    if (q === 'success') dash.appendChild(F.el('div', 'ok', 'Payment received (test). Your plan is active and the locked items below are now open.'));
    if (q === 'failed') dash.appendChild(F.el('div', 'err', 'The test payment failed. Nothing was charged and nothing was unlocked.'));
    var h = F.el('div', 'row');
    var t = F.el('div'); t.appendChild(F.el('h1', null, me.domain)); t.appendChild(F.el('div', 'muted', 'Logged in as ' + me.email));
    h.appendChild(t);
    var out = F.el('button', 'btn ghost', 'Log out'); out.type = 'button';
    out.addEventListener('click', function () { F.call('POST', '/flow/logout').then(function () { F.clearSession(); location.href = '/account/'; }); });
    h.appendChild(out); dash.appendChild(h);

    var e = me.entitlement;
    var ec = F.el('div', 'card' + (e.active ? '' : ' dark'));
    if (e.active) {
      ec.appendChild(F.el('b', null, 'Plan: ' + (e.product === 'both' ? 'DPDP + SOC 2' : NAMES[e.product]) + ' (' + e.interval + ')'));
      ec.appendChild(F.el('div', 'muted', e.cancelled ? 'Cancelled. Access continues until ' + fmtDate(e.period_end) + '.' : 'Active. Renews around ' + fmtDate(e.period_end) + '.'));
      if (!e.cancelled) {
        var cb = F.el('button', 'btn ghost', 'Cancel plan'); cb.type = 'button'; cb.style.marginTop = '10px';
        cb.addEventListener('click', function () {
          if (!confirm('Cancel? You keep access until ' + fmtDate(e.period_end) + '.')) return;
          F.call('POST', '/flow/cancel').then(function () { load(); });
        });
        ec.appendChild(cb);
      }
    } else {
      ec.appendChild(F.el('b', null, 'Free plan: score and what is wrong.'));
      ec.appendChild(F.el('p', null, 'Free means 3 logins per domain and 1 free scan, shared by everyone on this domain. What to fix, re-scans and the signed report are locked.'));
      var ub = F.el('a', 'btn yellow', 'See plans'); ub.href = '/account/pricing.html';
      ec.appendChild(ub);
    }
    dash.appendChild(ec);

    ['dpdp', 'soc2'].forEach(function (fw) {
      var s = me.scans.filter(function (x) { return x.framework === fw; })[0];
      var ent = e.frameworks.indexOf(fw) !== -1;
      if (s) dash.appendChild(scanCard(s, ent, me));
      else if (me.scans.length === 0 || e.active || true) dash.appendChild(emptyCard(fw, ent, me));
    });

    if (me.history.length) {
      var hc = F.el('div', 'card'); hc.appendChild(F.el('h2', null, 'History'));
      me.history.forEach(function (x) { hc.appendChild(F.el('div', 'mono', x.scanned_at + '  ' + NAMES[x.framework] + '  ' + (x.kind) + '  score ' + (x.score ? x.score.value + '/' + x.score.of : 'n/a'))); });
      dash.appendChild(hc);
    }
    dash.appendChild(F.el('p', 'muted', 'Findings are public-footprint posture gaps to review. They are not an attestation, audit opinion or legal conclusion.'));
  }

  function load() {
    F.call('GET', '/flow/me').then(function (r) {
      if (r.status === 401) { F.clearSession(); return showLogin(); }
      render(r.body);
    }).catch(function () { showLogin('Could not reach the server.'); });
  }

  var token = new URLSearchParams(location.search).get('token');
  if (token) {
    F.call('POST', '/flow/session', { token: token }).then(function (r) {
      history.replaceState(null, '', '/account/');
      if (!r.ok) return showLogin('That login link has expired or was already used. Request a new one below.');
      F.setSession(r.body.session_token); load();
    });
  } else if (F.session()) load();
  else showLogin();
})();
