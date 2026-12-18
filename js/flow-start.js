// /start/ : pick scan, domain + work email, mail a login link. The free scan starts after the link is opened (/account/).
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
      if (!r.ok) { go.disabled = false; return showErr(r.status === 429 ? 'too_many_requests' : r.body.error); }
      // Same answer for every address: no hint whether this email already has a login.
      done('Check your email for a login link',
        'If the details are valid, a single-use login link is on its way. It expires in 15 minutes. Open it to start your free scan. Check spam if it does not arrive.');
    }).catch(function () { go.disabled = false; showErr('network_error'); });
  });
})();
