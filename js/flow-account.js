// /account/ : magic-link exchange, login form, dashboard with locked actions.
(function () {
  var F = window.JuroFlow;
  var $ = function (id) { return document.getElementById(id); };
  var NAMES = { dpdp: 'DPDP', soc2: 'SOC 2' };
  var dash = $('dash'), login = $('login');

  function paywall(fw) { location.href = '/account/pricing.html?product=' + encodeURIComponent(fw || 'both'); }

  function showLogin(note) {
    dash.hidden = true; login.hidden = false;
    if (memPending) { storePending(memPending); memPending = null; }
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
      if (!F.checkoutUrlOk(r.body.checkout_url)) { btn.disabled = false; btn.textContent = old; alert('Checkout could not be opened. Please try again or email us.'); return; }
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
    c.appendChild(F.el('p', 'offer-lede', 'Fix, re-scan, and send buyers a report that shows it.'));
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

  var SEV_ORDER = ['critical', 'high', 'medium', 'low'];

  // Whole months from now until May 2027 (the DPDP Rules main obligations date). 0 once reached.
  function monthsToMay2027() {
    var d = new Date();
    var m = (2027 - d.getFullYear()) * 12 + (4 - d.getMonth());
    return m > 0 ? m : 0;
  }

  function reasonNode(fw) {
    var p = F.el('p', 'why');
    if (fw === 'dpdp') {
      var m = monthsToMay2027();
      p.textContent = 'The main DPDP Rules obligations (notice, consent, security safeguards, user rights) apply from May 2027, 18 months after the Rules were notified on 13 Nov 2025' + (m ? ' (' + m + (m === 1 ? ' month' : ' months') + ' away)' : '') + '. Failing to take reasonable security safeguards can bring a penalty of up to ₹250 crore.';
    } else {
      p.textContent = 'Buyers ask for a SOC 2 report in vendor security reviews, and a Type 1 audit takes weeks to prepare. What is visible from outside is what their reviewers see first.';
    }
    return p;
  }

  function riskPanel(s, domain) {
    var n = s.findings.length;
    var c = F.el('section', 'risk');
    var hid = 'risk-' + s.framework;
    c.setAttribute('aria-labelledby', hid);
    var top = F.el('div', 'risk-top');
    var l = F.el('div', 'risk-main');
    l.appendChild(F.el('p', 'risk-scan', NAMES[s.framework] + ' scan, last run ' + s.scanned_at + ' UTC (' + (s.kind === 'free' ? 'free run' : 're-scan') + ')'));
    var h = F.el('h2', 'risk-h');
    h.id = hid;
    h.appendChild(F.el('span', 'risk-n', String(n)));
    h.appendChild(document.createTextNode((n === 1 ? ' issue' : ' issues') + ' anyone can see on ' + domain));
    l.appendChild(h);
    l.appendChild(F.el('p', 'risk-sub', 'Anyone can see these from outside, including your customers and their security reviewers.'));
    top.appendChild(l);
    var sc = F.el('div', 'risk-score');
    if (s.score) {
      sc.appendChild(F.el('span', 'risk-score-v', String(s.score.value)));
      sc.appendChild(F.el('span', 'risk-score-of', ' / ' + s.score.of));
      sc.appendChild(F.el('span', 'risk-score-k', s.score.kind === 'signals' ? 'signals observed' : 'posture score'));
    } else sc.appendChild(F.el('span', 'risk-score-v', 'n/a'));
    top.appendChild(sc);
    c.appendChild(top);
    // One block per finding, coloured by severity; the legend repeats the counts in text.
    var ledger = F.el('div', 'ledger');
    ledger.setAttribute('aria-hidden', 'true');
    var cnt = {};
    SEV_ORDER.forEach(function (k) {
      s.findings.filter(function (f) { return f.sev === k; }).forEach(function () { ledger.appendChild(F.el('i', 'cell ' + k)); });
    });
    s.findings.forEach(function (f) { cnt[f.sev] = (cnt[f.sev] || 0) + 1; });
    s.findings.filter(function (f) { return SEV_ORDER.indexOf(f.sev) === -1; }).forEach(function () { ledger.appendChild(F.el('i', 'cell low')); });
    c.appendChild(ledger);
    var lg = F.el('ul', 'legend');
    SEV_ORDER.forEach(function (k) {
      if (!cnt[k]) return;
      var li = F.el('li', null);
      li.appendChild(F.el('i', 'cell ' + k));
      li.appendChild(document.createTextNode(cnt[k] + ' ' + k));
      lg.appendChild(li);
    });
    c.appendChild(lg);
    c.appendChild(reasonNode(s.framework));
    if (s.demo) c.appendChild(F.el('span', 'demo-chip', 'DEMO RESULT, NOT A REAL SCAN'));
    return c;
  }

  function downloadReport(s, me, fmt, btn, status) {
    var old = btn.textContent;
    btn.disabled = true; status.textContent = 'Preparing the report...';
    var url = F.api + '/flow/report?framework=' + encodeURIComponent(s.framework) + (fmt === 'pdf' ? '&format=pdf' : '');
    fetch(url, { headers: { Authorization: 'Bearer ' + F.session() } })
      .then(function (r) {
        if (r.status === 402) { paywall(s.framework); throw 0; }
        if (r.status === 401) { F.clearSession(); location.href = '/account/'; throw 0; }
        if (!r.ok) throw new Error('report');
        return r.blob();
      })
      .then(function (b) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = 'juro-report-' + me.domain + '-' + s.framework + (fmt === 'pdf' ? '.pdf' : '.json');
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        F.trackEvent('flow_report_downloaded', fmt);
        status.textContent = 'Report downloaded.';
      })
      .catch(function (e) { if (e !== 0) status.textContent = 'The report could not be prepared. Try again in a minute, or email help@jurocompliant.com.'; })
      .then(function () { btn.disabled = false; btn.textContent = old; });
  }

  function scanCard(s, entitled, me) {
    var wrap = F.el('div', 'scan');
    var fwKey = me && me.entitlement && me.entitlement.active ? 'both' : s.framework;
    if (s.findings.length) wrap.appendChild(riskPanel(s, me.domain));
    var c = F.el('div', 'card');
    if (!s.findings.length) {
      var row = F.el('div', 'row');
      var l = F.el('div');
      l.appendChild(F.el('h2', null, NAMES[s.framework] + ' scan: no gaps found'));
      l.appendChild(F.el('div', 'muted', 'Last run ' + s.scanned_at + ' UTC (' + (s.kind === 'free' ? 'free run' : 're-scan') + ')'));
      if (s.demo) l.appendChild(F.el('span', 'demo-chip', 'DEMO RESULT, NOT A REAL SCAN'));
      row.appendChild(l);
      var sc = F.el('div', 'score');
      if (s.score) { sc.textContent = s.score.value; sc.appendChild(F.el('small', null, ' / ' + s.score.of + (s.score.kind === 'signals' ? ' signals observed' : ' posture score'))); }
      else sc.textContent = 'n/a';
      row.appendChild(sc);
      c.appendChild(row);
      c.appendChild(F.el('p', 'muted', 'Nothing public failed the checks in this scan. Re-scan after any change to keep the evidence current.'));
    } else {
      c.appendChild(F.el('h3', null, 'What to fix'));
    }
    s.findings.forEach(function (f) { c.appendChild(findingNode(f, entitled, fwKey)); });
    wrap.appendChild(c);

    if (!entitled) { if (s.findings.length) wrap.appendChild(offerCard(s.framework, s.findings.length)); return wrap; }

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
    var status = F.el('p', 'muted dl-status'); status.setAttribute('role', 'status');
    var rp = F.el('button', 'btn ghost', 'Download signed report (PDF)'); rp.type = 'button';
    rp.addEventListener('click', function () { downloadReport(s, me, 'pdf', rp, status); });
    var js = F.el('button', 'linkbtn', 'Machine-readable copy (JSON)'); js.type = 'button';
    js.addEventListener('click', function () { downloadReport(s, me, 'json', js, status); });
    act.appendChild(rs); act.appendChild(rp); act.appendChild(js);
    c.appendChild(act);
    c.appendChild(status);
    c.appendChild(F.el('p', 'muted', 'Fixed something? Re-scan, then send buyers a report that shows it. Re-scans used: ' + me.rescans.used + ' of ' + me.rescans.limit + ' in the last 30 days. Local demo reports carry a sha256 digest and are marked unsigned.'));
    var chg = sessionStorage.getItem('juro_changes_' + s.framework);
    if (chg) {
      var ch2 = JSON.parse(chg);
      c.appendChild(F.el('div', 'ok', 'Change since last scan: score ' + ch2.score_from + ' to ' + ch2.score_to + '. Resolved: ' + (ch2.resolved_findings.join(', ') || 'none') + '. New: ' + (ch2.new_findings.join(', ') || 'none') + '.'));
    }
    return wrap;
  }

  // ---- Services: scoping-call requests (no online payment) ----
  var SERVICES = F.SERVICES;

  function fmtLong(s) {
    var d = new Date(s);
    return isNaN(d.getTime()) ? fmtDate(s) : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function latestScan(me) {
    var best = null;
    me.scans.forEach(function (s) { if (!best || String(s.scanned_at) > String(best.scanned_at)) best = s; });
    return best;
  }
  function primaryFramework(me) { var b = latestScan(me); return b ? b.framework : 'dpdp'; }
  function sentFor(me, key) { return (me.enquiries || []).filter(function (x) { return x.service === key; })[0]; }

  // Deep link /account/?enquiry=<service>: kept across login in localStorage for one hour.
  var PENDING_KEY = 'juro_pending_enquiry', PENDING_TTL = 3600000;
  var memPending = null;
  function validService(v) { return v === 'soc2_type1' || v === 'dpdp_assessment' ? v : null; }
  (function readDeepLink() {
    var u = new URL(location.href);
    var v = validService(u.searchParams.get('enquiry'));
    if (u.searchParams.has('enquiry')) {
      u.searchParams.delete('enquiry');
      history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
    }
    memPending = v;
  })();
  function storePending(svc) {
    try { localStorage.setItem(PENDING_KEY, JSON.stringify({ service: svc, ts: Date.now() })); } catch (e) {}
  }
  function takePending() {
    var svc = memPending; memPending = null;
    try {
      var raw = localStorage.getItem(PENDING_KEY);
      localStorage.removeItem(PENDING_KEY);
      if (!svc && raw) {
        var o = JSON.parse(raw);
        if (o && typeof o.ts === 'number' && Date.now() - o.ts < PENDING_TTL) svc = validService(o.service);
      }
    } catch (e) {}
    return svc;
  }

  function servicesSection(me) {
    var sec = F.el('section', 'services');
    sec.setAttribute('aria-labelledby', 'svc-h');
    var h = F.el('h2', null, 'Want us to do the work with you?'); h.id = 'svc-h';
    sec.appendChild(h);
    sec.appendChild(F.el('p', 'lede', 'A scan shows the gaps. We can help you close them. Tell us what you need and we will set up a call. Nothing is charged online.'));
    sec.appendChild(F.serviceRows(primaryFramework(me), me.scans.length > 0));
    var keys = Object.keys(SERVICES);
    var sent = keys.map(function (k) { return sentFor(me, k); }).filter(Boolean);
    if (sent.length === keys.length) {
      var latest = sent.map(function (x) { return x.created_at; }).sort().pop();
      sec.appendChild(F.el('p', 'svc-sent', 'Request sent on ' + fmtLong(latest)));
      return sec;
    }
    var def = F.serviceFor(primaryFramework(me));
    if (sentFor(me, def)) def = keys.filter(function (k) { return k !== def; })[0];
    if (sent.length) sec.appendChild(F.el('p', 'muted', 'Request sent on ' + fmtLong(sent[0].created_at) + ' for the ' + SERVICES[sent[0].service].name + '.'));
    var b = F.el('button', 'btn yellow', 'Talk to us about a full assessment'); b.type = 'button';
    b.addEventListener('click', function () { openEnquiry(def, me, b, sec); });
    sec.appendChild(b);
    return sec;
  }

  var dlg = null, dlgOpener = null;
  function field(id, label, node, hint) {
    var w = F.el('div', 'field');
    var l = F.el('label', null, label); l.setAttribute('for', id);
    w.appendChild(l); node.id = id; w.appendChild(node);
    if (hint) { var hh = F.el('div', 'muted', hint); hh.id = id + '-hint'; node.setAttribute('aria-describedby', hh.id); w.appendChild(hh); }
    return w;
  }
  function select(opts) {
    var s = F.el('select', 'sel');
    opts.forEach(function (o) { var e = F.el('option', null, o[1]); e.value = o[0]; s.appendChild(e); });
    return s;
  }

  function closeEnquiry() { if (dlg && dlg.open) dlg.close(); }

  function openEnquiry(key, me, opener, sec) {
    dlgOpener = opener;
    if (dlg) dlg.remove();
    dlg = F.el('dialog', 'enq');
    dlg.setAttribute('aria-labelledby', 'enq-h');
    var box = F.el('div', 'enq-box');
    var h = F.el('h2', null, 'Request a scoping call'); h.id = 'enq-h';
    box.appendChild(h);
    box.appendChild(F.el('p', 'muted', 'Nothing is charged online. We email you within one working day to book a call.'));
    var form = F.el('form'); form.noValidate = true;
    var fs = F.el('fieldset', 'field svc-pick');
    fs.appendChild(F.el('legend', null, 'Service (required)'));
    var opts = [
      ['dpdp_assessment', SERVICES.dpdp_assessment.name + ', ' + SERVICES.dpdp_assessment.price.charAt(0).toLowerCase() + SERVICES.dpdp_assessment.price.slice(1)],
      ['soc2_type1', SERVICES.soc2_type1.name + ', ' + SERVICES.soc2_type1.price.charAt(0).toLowerCase() + SERVICES.soc2_type1.price.slice(1)],
      ['unsure', 'Not sure yet, help me choose']
    ];
    opts.forEach(function (o, i) {
      var lb = F.el('label', 'radio');
      var r = F.el('input'); r.type = 'radio'; r.name = 'enq-service'; r.value = o[0]; r.required = true;
      r.id = 'enq-svc-' + i; r.checked = o[0] === key;
      lb.appendChild(r); lb.appendChild(F.el('span', null, o[1]));
      fs.appendChild(lb);
    });
    form.appendChild(fs);
    var dom = F.el('input'); dom.type = 'text'; dom.readOnly = true; dom.value = me.domain;
    var em = F.el('input'); em.type = 'email'; em.readOnly = true; em.value = me.email;
    form.appendChild(field('enq-domain', 'Domain', dom));
    form.appendChild(field('enq-email', 'Your email', em));
    var size = select([['', 'Select a size'], ['1-50', '1 to 50 people'], ['51-200', '51 to 200 people'], ['201-1000', '201 to 1,000 people'], ['1000+', 'More than 1,000 people']]);
    size.required = true;
    form.appendChild(field('enq-size', 'Company size (required)', size));
    var cloud = F.el('input'); cloud.type = 'text'; cloud.maxLength = 60; cloud.autocomplete = 'off';
    form.appendChild(field('enq-cloud', 'Cloud provider (optional)', cloud, 'For example AWS, Azure, GCP or none.'));
    var dl = select([['', 'No preference'], ['1m', 'Within 1 month'], ['3m', 'Within 3 months'], ['6m', 'Within 6 months'], ['none', 'No deadline']]);
    form.appendChild(field('enq-deadline', 'Target timeline (optional)', dl));
    var notes = F.el('textarea'); notes.maxLength = 1000; notes.rows = 4;
    form.appendChild(field('enq-notes', 'Anything we should know (optional)', notes));
    var err = F.el('div'); err.setAttribute('role', 'alert'); form.appendChild(err);
    var acts = F.el('div', 'actions');
    var send = F.el('button', 'btn yellow', 'Send request'); send.type = 'submit';
    var cancel = F.el('button', 'btn ghost', 'Cancel'); cancel.type = 'button';
    cancel.addEventListener('click', closeEnquiry);
    acts.appendChild(send); acts.appendChild(cancel);
    form.appendChild(acts);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      err.textContent = '';
      if (!size.value) {
        err.appendChild(F.el('div', 'err', 'Select your company size so we can prepare for the call.'));
        size.setAttribute('aria-invalid', 'true'); size.focus(); return;
      }
      size.removeAttribute('aria-invalid');
      var picked = form.querySelector('input[name="enq-service"]:checked');
      if (!picked) {
        err.appendChild(F.el('div', 'err', 'Choose a service, or "Not sure yet" and we will help you decide.'));
        fs.querySelector('input').focus(); return;
      }
      var unsure = picked.value === 'unsure';
      var svc = unsure ? F.serviceFor(primaryFramework(me)) : picked.value;
      var body = { service: svc, company_size: size.value };
      if (cloud.value.trim()) body.cloud = cloud.value.trim().slice(0, 60);
      if (dl.value) body.deadline = dl.value;
      var nt = notes.value.trim();
      if (unsure) nt = 'Not sure which service' + (nt ? '. ' + nt : '');
      if (nt) body.notes = nt.slice(0, 1000);
      send.disabled = true; send.textContent = 'Sending...';
      F.call('POST', '/flow/enquiry', body).then(function (r) {
        if (r.status === 401) { F.clearSession(); location.href = '/account/'; return; }
        if (!r.ok || !r.body.ok) {
          send.disabled = false; send.textContent = 'Send request';
          var msg = r.status === 429 ? 'Too many requests. Try again in a few minutes, or email help@jurocompliant.com.' : 'We could not send your request. Check the details and try again, or email help@jurocompliant.com.';
          err.textContent = ''; err.appendChild(F.el('div', 'err', msg)); return;
        }
        F.trackEvent('flow_enquiry_sent', svc);
        me.enquiries = (me.enquiries || []).concat([{ service: svc, created_at: new Date().toISOString() }]);
        box.textContent = '';
        var h2 = F.el('h2', null, 'Request sent'); h2.id = 'enq-h'; h2.tabIndex = -1;
        box.appendChild(h2);
        var ok = F.el('div', 'ok'); ok.setAttribute('role', 'status');
        ok.textContent = 'Request sent. We\'ll email ' + me.email + ' within one working day to book the call.';
        box.appendChild(ok);
        var done = F.el('button', 'btn yellow', 'Close'); done.type = 'button';
        done.addEventListener('click', closeEnquiry);
        box.appendChild(done);
        h2.focus();
        var fresh = servicesSection(me);
        sec.replaceWith(fresh);
        dlgOpener = fresh.querySelector('h2');
        if (dlgOpener) dlgOpener.tabIndex = -1;
        sec = fresh;
      });
    });
    box.appendChild(form);
    dlg.appendChild(box);
    document.body.appendChild(dlg);
    dlg.addEventListener('close', function () {
      document.body.classList.remove('enq-open');
      var o = dlgOpener && document.body.contains(dlgOpener) ? dlgOpener : null;
      dlg.remove(); dlg = null;
      if (o) o.focus();
    });
    // Keep Tab inside the dialog (showModal also makes the page inert).
    dlg.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      var f = dlg.querySelectorAll('button:not([disabled]),input:not([readonly]),select,textarea,[tabindex="-1"]');
      var list = Array.prototype.filter.call(f, function (n) { return n.tabIndex !== -1 || n === document.activeElement; });
      if (!list.length) return;
      var first = list[0], last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    document.body.classList.add('enq-open');
    dlg.showModal();
    size.focus();
    F.trackEvent('flow_enquiry_opened', key);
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

  function render(me, note) {
    login.hidden = true; dash.hidden = false; dash.textContent = '';
    if (me.free_scan === 'failed') dash.appendChild(scanNote('failed'));
    else if (note === 'slow') dash.appendChild(scanNote('slow'));
    var q = new URLSearchParams(location.search).get('checkout');
    if (q === 'success' || q === 'failed') F.trackEvent('flow_checkout_returned', q);
    F.trackEvent('flow_dashboard_viewed', me.entitlement && me.entitlement.active ? 'paid' : 'free');
    if (q === 'success') {
      var upgraded = false;
      try { upgraded = sessionStorage.getItem('juro_upgrade_refund') === '1'; sessionStorage.removeItem('juro_upgrade_refund'); } catch (e) {}
      dash.appendChild(F.el('div', 'ok', 'Payment received. Your plan is active: how to fix each issue, re-scans and the signed report are open.' + (upgraded ? ' The unused days of your old plan are being refunded to your card.' : '')));
    }
    if (q === 'failed') dash.appendChild(F.el('div', 'err', 'The payment failed. Nothing was charged and nothing was unlocked.'));
    var h = F.el('div', 'row');
    var t = F.el('div'); t.appendChild(F.el('h1', null, me.domain)); t.appendChild(F.el('div', 'muted', 'Logged in as ' + me.email));
    h.appendChild(t);
    var out = F.el('button', 'btn ghost', 'Log out'); out.type = 'button';
    out.addEventListener('click', function () { F.call('POST', '/flow/logout').then(function () { F.clearSession(); location.href = '/account/'; }); });
    h.appendChild(out); dash.appendChild(h);

    var e = me.entitlement, planCard = null;
    // Renewal waiting on the buyer (past_due): access continues, so this is a notice, not an error.
    if (e.active && typeof e.renewal_notice === 'string' && e.renewal_notice) {
      var rb = F.el('div', 'note renewal-notice', e.renewal_notice); rb.setAttribute('role', 'status');
      dash.appendChild(rb);
    }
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
      planCard = ec;
    }

    ['dpdp', 'soc2'].forEach(function (fw) {
      var s = me.scans.filter(function (x) { return x.framework === fw; })[0];
      var ent = e.frameworks.indexOf(fw) !== -1;
      if (s) dash.appendChild(scanCard(s, ent, me));
      else dash.appendChild(emptyCard(fw, ent, me));
    });

    if (planCard) dash.appendChild(planCard);
    dash.appendChild(servicesSection(me));

    if (me.history.length) {
      var hc = F.el('div', 'card'); hc.appendChild(F.el('h2', null, 'History'));
      me.history.forEach(function (x) { hc.appendChild(F.el('div', 'mono', x.scanned_at + '  ' + NAMES[x.framework] + '  ' + (x.kind) + '  score ' + (x.score ? x.score.value + '/' + x.score.of : 'n/a'))); });
      dash.appendChild(hc);
    }
    dash.appendChild(F.el('p', 'muted', 'Findings are public-footprint posture gaps to review. They are not an attestation, audit opinion or legal conclusion.'));
  }

  // Free scan animation (moved from /start/). Runs while /flow/me says free_scan === "scanning".
  var STEPS = {
    generic: [
      ['Check Site', 'Checking if the website is reachable...'],
      ['Load Page', 'Loading the website in a browser...'],
      ['Collect Signals', 'Collecting public signals from the site...'],
      ['Run Checks', 'Running the checks for your scan...'],
      ['Match Rules', 'Matching findings to the framework...'],
      ['Show Results', 'Building your report...']
    ],
    dpdp: [
      ['Check Site', 'Checking if the website is reachable...'],
      ['Load Page', 'Loading the website in a browser...'],
      ['Check Data Collection', 'Checking what data is being collected...'],
      ['Check Permission', 'Checking if the site asks your permission...'],
      ['Match Privacy Rules', 'Matching findings to privacy rules...'],
      ['Show Results', 'Building your report...']
    ],
    soc2: [
      ['Check Site', 'Checking if the website is reachable...'],
      ['Load Page', 'Loading the homepage...'],
      ['Headers', 'Reading security headers...'],
      ['DNS', 'Looking up SPF and DMARC records...'],
      ['Policies', 'Checking security and privacy page links...'],
      ['Results', 'Building your SOC 2 signals...']
    ]
  };
  // Facts reused verbatim from the DPDP scanner hub (js/main.js). DPDP scans only.
  var FACTS = [
    ['79.6% of sites that ask for permission still collect your data before you click anything.', 'ComplyZero Research (2026)', '6,000+ Indian websites \u00B7 Feb 2026', 'https://www.complyzero.com/research/state-of-cookie-compliance-india-2026'],
    ['Only 4.1% of Indian websites ask for your permission before collecting data.', 'ComplyZero', 'State of Cookie Compliance in India 2026', 'https://www.complyzero.com/research/state-of-cookie-compliance-india-2026'],
    ['85% of websites collect your data before you agree to anything.', 'PreConsent.io', '10,228 sites scanned \u00B7 Mar 2026', 'https://preconsent.io/'],
    ['82% of data collected on Indian sites is for ads, not necessary site functions.', 'ComplyZero', '6,000+ Indian sites \u00B7 Feb 2026', 'https://www.complyzero.com/research/state-of-cookie-compliance-india-2026']
  ];
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var modal = $('scanModal'), timers = [], pipeIdx = 0, pipeSteps = STEPS.generic;
  function setSteps(idx, allDone) {
    var els = document.querySelectorAll('#scanModal .step');
    for (var i = 0; i < els.length; i++) {
      els[i].classList.toggle('is-done', allDone || i < idx);
      els[i].classList.toggle('is-active', !allDone && i === idx);
    }
  }
  function showFact(i) {
    var f = FACTS[i % FACTS.length];
    $('factText').textContent = f[0]; $('factSource').textContent = f[1]; $('factSource').href = f[3]; $('factDetail').textContent = f[2];
  }
  function startPipeline(fw) {
    if (modal.classList.contains('is-open')) return;
    var key = (fw === 'dpdp' || fw === 'soc2') ? fw : 'generic', st = STEPS[key];
    var labels = document.querySelectorAll('#scanModal .step-label');
    for (var i = 0; i < labels.length; i++) labels[i].textContent = st[i][0];
    pipeSteps = st;
    pipeIdx = 0; $('progressStatus').textContent = st[0][1]; setSteps(0, false);
    var fi = 0;
    $('factCard').hidden = key !== 'dpdp';
    if (key === 'dpdp') { showFact(0); timers.push(setInterval(function () { showFact(++fi); }, 6000)); }
    // Steps 1-5 advance on a timer; the last step stays active until the scan is really done.
    timers.push(setInterval(function () {
      if (pipeIdx < pipeSteps.length - 1) { pipeIdx++; $('progressStatus').textContent = pipeSteps[pipeIdx][1]; setSteps(pipeIdx, false); }
    }, 4000));
    modal.classList.add('is-open');
  }
  function stopPipeline() { timers.forEach(clearInterval); timers = []; modal.classList.remove('is-open'); }
  function finishPipeline(cb) {
    timers.forEach(clearInterval); timers = [];
    setSteps(0, true);
    var labels = document.querySelectorAll('#scanModal .step-label');
    labels[labels.length - 1].textContent = 'Scan complete';
    $('progressStatus').textContent = 'Scan complete.';
    setTimeout(function () { modal.classList.remove('is-open'); cb(); }, reduce ? 300 : 700);
  }
  function pollScan(tries) {
    setTimeout(function () {
      F.call('GET', '/flow/me').then(function (r) {
        if (r.status === 401) { stopPipeline(); F.clearSession(); return showLogin(); }
        var fs = r.body && r.body.free_scan;
        if (fs === 'scanning' && tries < 150) return pollScan(tries + 1);
        if (fs === 'scanning') { stopPipeline(); return render(r.body, 'slow'); }
        if (fs === 'failed') { stopPipeline(); return render(r.body); }
        finishPipeline(function () { render(r.body); });
      }).catch(function () { if (tries < 150) pollScan(tries + 1); else { stopPipeline(); showLogin('Could not reach the server.'); } });
    }, 2000);
  }
  function scanNote(kind) {
    var c = F.el('div', kind === 'failed' ? 'err' : 'note');
    c.setAttribute('role', 'status');
    c.appendChild(F.el('b', null, kind === 'failed' ? 'Your free scan did not finish. ' : 'Your free scan is taking longer than usual. '));
    c.appendChild(document.createTextNode(kind === 'failed'
      ? 'Your free run was not used. Check that the site is public, then log in again from a new link to retry, or email help@jurocompliant.com and we will run it for you.'
      : 'Refresh this page in a minute to see the result, or email help@jurocompliant.com.'));
    return c;
  }

  function load() {
    Promise.all([F.call('GET', '/flow/me'), F.call('GET', '/flow/pricing').catch(function () { return { body: {} }; })]).then(function (rs) {
      var r = rs[0];
      if (r.status === 401) { F.clearSession(); return showLogin(); }
      PLANS = (rs[1].body && rs[1].body.plans) || [];
      render(r.body);
      if (r.body.free_scan === 'scanning') { startPipeline(r.body.free_scan_framework); pollScan(0); }
      var want = takePending();
      if (want) {
        var me = r.body, btn = dash.querySelector('.services .btn');
        if (btn && Object.keys(SERVICES).some(function (k) { return !sentFor(me, k); })) openEnquiry(want, me, btn, dash.querySelector('.services'));
      }
    }).catch(function () { showLogin('Could not reach the server.'); });
  }

  // One-time magic-link token: it is only ever sent to the API, which decides whether it is valid.
  // Nothing on this page is unlocked by the value itself.
  function exchangeToken(token) {
    // Strip the one-time token from the address bar before anything else runs.
    history.replaceState(null, '', '/account/');
    F.call('POST', '/flow/session', { token: token }).then(function (r) {
      if (!r.ok) return showLogin(r.body.error === 'login_limit_reached' ? F.err('login_limit_reached') : 'That login link has expired or was already used. Request a new one below.');
      F.setSession(r.body.session_token); F.initNav(); load();
    }).catch(function () { showLogin('Could not reach the server.'); });
  }
  var tokens = new URLSearchParams(location.search).getAll('token').slice(0, 1);
  tokens.forEach(exchangeToken);
  if (tokens.length === 0) { if (F.session()) load(); else showLogin(); }
})();
