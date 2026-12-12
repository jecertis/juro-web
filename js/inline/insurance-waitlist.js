  // Insurance waitlist form
  (function () {
    var form = document.getElementById('insuranceWaitlistForm');
    var emailInput = document.getElementById('waitlistEmail');
    var submitBtn = document.getElementById('waitlistBtn');
    var errorEl = document.getElementById('waitlistError');
    var successEl = document.getElementById('waitlistSuccess');

    if (!form) return;

    form.addEventListener('submit', function (e) {
      e.preventDefault();

      var email = emailInput.value.trim();
      errorEl.style.display = 'none';
      errorEl.textContent = '';

      if (!email) {
        errorEl.textContent = 'Please enter your email address.';
        errorEl.style.display = 'block';
        emailInput.focus();
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting…';

      var base = (window.JURO_API_URL) || 'http://localhost:3000';
      fetch(base + '/api/v1/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email, source: 'insurance-waitlist', consent_version: '2026-04' }),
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
          submitBtn.textContent = 'Join the cohort';
          errorEl.textContent = 'Something went wrong — please try again or email help@jurocompliant.com.';
          errorEl.style.display = 'block';
        });
    });
  })();
