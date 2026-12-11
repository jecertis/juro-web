// /start/ : pick scan, domain + work email, run scan, tell the user to check email.
(function () {
  var F = window.JuroFlow;
  var $ = function (id) { return document.getElementById(id); };
  var form = $('startForm'), msg = $('msg'), go = $('go'), status = $('status');
  if (F.isLocal()) $('demoChip').hidden = false;

  var qd = new URLSearchParams(location.search).get('domain');
  if (qd) $('domain').value = qd.slice(0, 253);
  var t = new URLSearchParams(location.search).get('type');
  if (t === 'soc2' || t === 'dpdp') document.querySelector('input[name=framework][value=' + t + ']').checked = true;

  function showErr(code) { msg.textContent = ''; var d = F.el('div', 'err', F.err(code)); msg.appendChild(d); }

  function done(title, detail) {
    form.hidden = true;
    status.hidden = false;
    status.textContent = '';
    var c = F.el('div', 'card');
    c.appendChild(F.el('h1', null, title));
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
  }

  function poll(id, tries) {
    F.call('GET', '/flow/start/' + id).then(function (r) {
      if (r.body.status === 'scanning' && tries < 150) return setTimeout(function () { poll(id, tries + 1); }, 2000);
      if (r.body.status === 'done') return done('Check your email for your login link', 'The scan finished. We sent a single-use login link to your work email. It expires in 15 minutes.');
      go.disabled = false; status.hidden = true; form.hidden = false;
      showErr(r.body.error || 'scan_failed');
    }).catch(function () { go.disabled = false; status.hidden = true; form.hidden = false; showErr('scan_failed'); });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    msg.textContent = '';
    go.disabled = true;
    F.call('POST', '/flow/start', {
      domain: $('domain').value,
      email: $('email').value,
      framework: document.querySelector('input[name=framework]:checked').value
    }).then(function (r) {
      if (!r.ok) { go.disabled = false; return showErr(r.body.error); }
      if (r.body.status === 'link_sent') {
        return done('Check your email for your login link',
          r.body.free_run === 'already_used'
            ? 'This domain has already used its one free scan. We sent you a login link to see the existing result.'
            : 'You already have a login for this domain. We sent a fresh login link.');
      }
      status.hidden = false; status.textContent = ''; form.hidden = true;
      var box = F.el('div', 'card');
      box.appendChild(F.el('span', 'spin'));
      box.appendChild(document.createTextNode('Scanning ' + $('domain').value + '. This usually takes under a minute.'));
      status.appendChild(box);
      poll(r.body.job_id, 0);
    }).catch(function () { go.disabled = false; showErr('scan_failed'); });
  });
})();
