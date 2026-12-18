// Homepage flow v2 switch (BL-MKT-133). Runs after /config.js (both deferred).
// Only when window.JURO_FLOW_V2 is true: the two scan doors go to /start/ and
// the free-login note appears. Otherwise the page is untouched.
(function () {
  if (window.JURO_FLOW_V2 !== true) return;
  var d = document.getElementById('door-dpdp'), s = document.getElementById('door-soc2'), n = document.getElementById('flowNote');
  if (d) d.setAttribute('href', '/start/?type=dpdp');
  if (s) s.setAttribute('href', '/start/?type=soc2');
  if (n) {
    n.appendChild(document.createElement('strong')).textContent = '3 free logins per domain, 1 free scan.';
    n.appendChild(document.createTextNode(' Scans start with your work email. '));
    var a = n.appendChild(document.createElement('a'));
    a.href = '/account/pricing.html'; a.style.color = '#F5C400'; a.textContent = 'See plans';
    n.appendChild(document.createTextNode('.'));
    n.hidden = false;
  }
})();
