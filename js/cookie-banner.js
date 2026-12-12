// Cookie settings notice (BL-MKT-134). This site sets no cookies and loads no
// third-party trackers, so there is nothing to accept or reject. The notice
// says so, links to the cookie policy, and can be closed. Closing is
// remembered for the browser session only, in sessionStorage (not a cookie).
(function () {
  var KEY = 'juro_cookie_notice_closed';
  var ID = 'cookieBanner';
  function closedAlready() {
    try { return sessionStorage.getItem(KEY) === '1'; } catch (_) { return false; }
  }
  function remember() {
    try { sessionStorage.setItem(KEY, '1'); } catch (_) {}
  }
  function build() {
    if (document.getElementById(ID) || closedAlready() || !document.body) return;
    var box = document.createElement('div');
    box.id = ID;
    box.className = 'cookie-banner';
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', 'Cookie settings');

    var text = document.createElement('div');
    text.className = 'cookie-banner-text';
    var h = document.createElement('p');
    h.className = 'cookie-banner-title';
    h.textContent = 'Cookie settings';
    var p = document.createElement('p');
    p.className = 'cookie-banner-body';
    p.appendChild(document.createTextNode(
      'This site uses no cookies and no third-party trackers. We count page visits without cookies. '));
    var a = document.createElement('a');
    a.href = '/privacy.html#cookies';
    a.textContent = 'Cookie policy';
    p.appendChild(a);
    text.appendChild(h);
    text.appendChild(p);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cookie-banner-close';
    btn.textContent = 'Close';
    btn.addEventListener('click', function () {
      remember();
      document.body.style.paddingBottom = document.body.getAttribute('data-cookie-pad') || '';
      document.body.removeAttribute('data-cookie-pad');
      box.parentNode.removeChild(box);
    });

    box.appendChild(text);
    box.appendChild(btn);
    document.body.appendChild(box);
    // Keep the notice from permanently covering the end of the page.
    document.body.setAttribute('data-cookie-pad', document.body.style.paddingBottom || '');
    var base = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    document.body.style.paddingBottom = (base + box.offsetHeight) + 'px';
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
