  // Partner inquiry form — posts to the existing /api/v1/leads endpoint.
  // source: 'demo' is reused deliberately (the leads API's VALID_SOURCES
  // allowlist — juro/src/routes/leads.ts — does not yet include a
  // 'partners' value; adding one is a backend change outside juro-web's
  // scope). Firm name and inquiry framing are captured in the `name` field
  // so the founder can triage from the email notification.
  (function () {
    var form = document.getElementById('partnerInquiryForm');
    var nameInput = document.getElementById('inquiryName');
    var firmInput = document.getElementById('inquiryFirm');
    var emailInput = document.getElementById('inquiryEmail');
    var websiteInput = document.getElementById('inquiryWebsite');
    var submitBtn = document.getElementById('inquiryBtn');
    var errorEl = document.getElementById('inquiryError');
    var successEl = document.getElementById('inquirySuccess');

    if (!form) return;

    form.addEventListener('submit', function (e) {
      e.preventDefault();

      var email = emailInput.value.trim();
      var firm = firmInput.value.trim();
      var name = nameInput.value.trim();
      errorEl.style.display = 'none';
      errorEl.textContent = '';

      if (!email) {
        errorEl.textContent = 'Please enter your work email address.';
        errorEl.style.display = 'block';
        emailInput.focus();
        return;
      }
      if (websiteInput.value.trim() !== '') {
        // Honeypot tripped — behave as if it succeeded, do nothing further.
        form.style.display = 'none';
        successEl.style.display = 'block';
        return;
      }

      var combinedName = [name, firm].filter(Boolean).join(' - ') || undefined;

      submitBtn.disabled = true;
      submitBtn.textContent = 'Sending…';

      var base = (window.JURO_API_URL) || 'http://localhost:3000';
      var q = new URLSearchParams(window.location.search);
      fetch(base + '/api/v1/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email,
          name: combinedName,
          source: 'demo',
          consent_version: '2026-04',
          referrer: document.referrer || undefined,
          utm_source: q.get('utm_source') || undefined,
          utm_medium: q.get('utm_medium') || undefined,
          utm_campaign: q.get('utm_campaign') || undefined
        }),
        mode: 'cors',
        credentials: 'omit'
      })
        .then(function (res) {
          if (!res.ok) {
            return res.text().then(function () {
              throw new Error('server_error');
            });
          }
          return res;
        })
        .then(function () {
          form.style.display = 'none';
          errorEl.style.display = 'none';
          successEl.style.display = 'block';
        })
        .catch(function () {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Send inquiry';
          errorEl.textContent = 'Something went wrong. Please try again or email help@jurocompliant.com.';
          errorEl.style.display = 'block';
        });
    });
  })();
