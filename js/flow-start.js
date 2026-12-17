// /start/ : pick scan, domain + work email, run scan, tell the user to check email.
(function () {
  var F = window.JuroFlow;
  var $ = function (id) { return document.getElementById(id); };
  var form = $('startForm'), msg = $('msg'), go = $('go'), status = $('status');
  if (F.isLocal()) $('demoChip').hidden = false;

  var qs = new URLSearchParams(location.search);
  var qd = qs.get('domain');
  if (qd) $('domain').value = qd.slice(0, 253);
  var t = qs.get('type');
  var hasType = (t === 'soc2' || t === 'dpdp');
  var NAMES = { dpdp: 'DPDP', soc2: 'SOC 2' };
  var WHO = { dpdp: 'for Indian companies', soc2: 'for companies selling to US buyers' };
  var cur = hasType ? t : 'dpdp';

  function framework() { return hasType ? cur : document.querySelector('input[name=framework]:checked').value; }

  function applyType() {
    var other = cur === 'dpdp' ? 'soc2' : 'dpdp';
    $('startH1').textContent = 'Start your free ' + NAMES[cur] + ' scan';
    $('chosenText').textContent = NAMES[cur] + ' scan, ' + WHO[cur] + '.';
    $('switchType').textContent = 'Switch to ' + NAMES[other];
    $('expect').textContent = cur === 'soc2'
      ? 'Free: your score and what is wrong. Plans from $49 a month add how to fix it, re-scans and a signed report.'
      : 'Free: your score and what is wrong. Plans from \u20B94,999 a month + GST add how to fix it, re-scans and a signed report.';
  }
  if (hasType) {
    $('chosen').hidden = false;
    $('switchType').addEventListener('click', function () { cur = cur === 'dpdp' ? 'soc2' : 'dpdp'; F.trackEvent('flow_scan_switched', cur); applyType(); });
    applyType();
  } else {
    $('pickerSet').hidden = false;
    var radios = document.querySelectorAll('input[name=framework]');
    var upd = function () { cur = framework(); applyType(); $('chosen').hidden = true; $('startH1').textContent = 'Start your free scan'; };
    for (var i = 0; i < radios.length; i++) radios[i].addEventListener('change', upd);
    upd();
  }
  if (qd) $('email').focus();

  var STEPS = {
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
  var modal = $('scanModal'), timers = [], pipe = { idx: 0, fw: 'dpdp' };

  function setSteps(idx, allDone) {
    var els = document.querySelectorAll('#scanModal .step');
    for (var i = 0; i < els.length; i++) {
      var n = i + 1;
      els[i].classList.toggle('is-done', allDone || n < idx + 1);
      els[i].classList.toggle('is-active', !allDone && n === idx + 1);
    }
  }
  function showFact(i) {
    var f = FACTS[i % FACTS.length];
    $('factText').textContent = f[0]; $('factSource').textContent = f[1]; $('factSource').href = f[3]; $('factDetail').textContent = f[2];
  }
  function startPipeline(fw) {
    var st = STEPS[fw], labels = document.querySelectorAll('#scanModal .step-label');
    for (var i = 0; i < labels.length; i++) labels[i].textContent = st[i][0];
    pipe.idx = 0; pipe.fw = fw;
    $('progressStatus').textContent = st[0][1]; setSteps(0, false);
    var fi = 0;
    $('factCard').hidden = fw !== 'dpdp';
    if (fw === 'dpdp') { showFact(0); timers.push(setInterval(function () { showFact(++fi); }, 6000)); }
    // Steps 1-5 advance on a timer; the last step stays active until the scan returns.
    timers.push(setInterval(function () {
      if (pipe.idx < st.length - 1) { pipe.idx++; $('progressStatus').textContent = st[pipe.idx][1]; setSteps(pipe.idx, false); }
    }, 4000));
    modal.classList.add('is-open');
  }
  function stopPipeline() { timers.forEach(clearInterval); timers = []; modal.classList.remove('is-open'); }
  function finishPipeline(cb) {
    timers.forEach(clearInterval); timers = [];
    setSteps(0, true);
    var labels = document.querySelectorAll('#scanModal .step-label');
    labels[labels.length - 1].textContent = 'Login link sent';
    $('progressStatus').textContent = 'Login link sent.';
    setTimeout(function () { modal.classList.remove('is-open'); cb(); }, reduce ? 300 : 700);
  }

  function showErr(code) { msg.textContent = ''; var d = F.el('div', 'err', F.err(code)); msg.appendChild(d); }

  function done(title, detail) {
    form.hidden = true;
    $('formHead').hidden = true;
    status.hidden = false;
    status.textContent = '';
    var c = F.el('div', 'card');
    var h = F.el('h1', null, title);
    h.tabIndex = -1;
    c.appendChild(h);
    c.appendChild(F.el('p', 'lede', detail));
    if (F.isLocal()) {
      var n = F.el('div', 'note');
      n.appendChild(F.el('b', null, 'Local demo: '));
      n.appendChild(document.createTextNode('no real email is sent. Open the '));
      var a = F.el('a', null, 'dev mailbox');
      a.href = F.apiRoot() + '/dev/mailbox';
      a.target = '_blank';
      n.appendChild(a);
      n.appendChild(document.createTextNode(' to see your login link.'));
      c.appendChild(n);
    }
    status.appendChild(c);
    h.focus();
  }

  function backToForm() { go.disabled = false; status.hidden = true; form.hidden = false; $('formHead').hidden = false; }

  function poll(id, tries) {
    F.call('GET', '/flow/start/' + id).then(function (r) {
      if (r.body.status === 'scanning' && tries < 150) return setTimeout(function () { poll(id, tries + 1); }, 2000);
      if (r.body.status === 'done') return finishPipeline(function () {
        var n = r.body.findings_count;
        if (typeof n === 'number') {
          var dom = $('domain').value;
          return done(n === 0 ? 'No issues found on ' + dom : 'We found ' + n + (n === 1 ? ' issue' : ' issues') + ' on ' + dom,
            'Your login link is in your inbox. It is single-use and expires in 15 minutes.');
        }
        return done('Check your email for your login link', 'The scan finished. We sent a single-use login link to your work email. It expires in 15 minutes.');
      });
      stopPipeline();
      backToForm();
      showErr(r.body.error || 'scan_failed');
    }).catch(function () { stopPipeline(); backToForm(); showErr('scan_failed'); });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    msg.textContent = '';
    go.disabled = true;
    F.trackEvent('flow_scan_submitted', framework());
    F.call('POST', '/flow/start', {
      domain: $('domain').value,
      email: $('email').value,
      framework: framework()
    }).then(function (r) {
      if (!r.ok) { go.disabled = false; return showErr(r.body.error); }
      if (r.body.status === 'link_sent') {
        return done('Check your email for your login link',
          r.body.free_run === 'already_used'
            ? 'This domain has already used its one free scan. We sent you a login link to see the existing result.'
            : 'You already have a login for this domain. We sent a fresh login link.');
      }
      startPipeline(framework());
      poll(r.body.job_id, 0);
    }).catch(function () { go.disabled = false; showErr('scan_failed'); });
  });
})();
