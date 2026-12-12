  // JS fallback in case the meta refresh is stripped or delayed by a QR-scanner
  // in-app browser. location.replace (not location.href) so this redirect stub
  // never occupies a back-button entry between the QR scan and the destination.
  (function () {
    var DEST = 'https://jurocompliant.com/strawman-scan.html?utm_source=business_card&utm_medium=qr&utm_campaign=strawman_scan&utm_content=card_qr';
    window.location.replace(DEST);
  })();
