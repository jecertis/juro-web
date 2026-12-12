  // Directory "Get listed" form — posts to the existing /api/v1/leads endpoint.
  // source: 'directory-listing' (juro/src/routes/leads.ts VALID_SOURCES,
  // BL-ENG-184, live on prod since the 2026-08-21 deploy per BL-OPS-032).
  // This page previously fell back to source: 'demo' with a comment saying
  // the backend didn't support a directory source yet -- that had gone
  // stale: the backend gained 'directory-listing' before this page was
  // updated to use it, so every prior submission was miscounted as a demo
  // request. Fixed here since it directly affects this pilot's own success
  // metric, which is exactly what BL-MKT-100's light-screening fields are
  // meant to help triage.
  //
  // Firm name, specialization, and region are packed into the `name` field
  // (clip(name, 100) server-side -- see leads.ts) so the founder can triage
  // from the email notification without a backend/schema change. The four
  // new light-screening fields (BL-MKT-100, founder decision 2026-08-24:
  // registration status, years practicing, DPDP/GDPR focus area, LinkedIn)
  // do NOT fit in that 100-char budget without truncating exactly the
  // fields the founder needs to see, so they are packed into `referrer`
  // instead (clip(referrer, 500) server-side -- much more headroom). The
  // required screening block goes FIRST in that string and the real
  // document.referrer second, so if anything gets clipped at 500 chars it's
  // the informational referrer, not the required screening answers.
  // Both fields are already-accepted request-body keys read by the existing
  // /admin leads panel -- no new backend field, column, or endpoint.
  //
  // Two-step form (founder follow-up decision, 2026-08-24): step 1 is the
  // original 4 fields (firm/email/specialization/region), step 2 is the 4
  // new required screening fields. novalidate stays on <form> and every
  // field is checked manually below, consistent with the single-step
  // version this replaced -- HTML5 required/novalidate alone would validate
  // hidden step-2 fields even while step 1 is showing.
  (function () {
    var form = document.getElementById('directoryListingForm');
    var step1 = document.getElementById('listingStep1');
    var step2 = document.getElementById('listingStep2');
    var nextBtn = document.getElementById('listingNextBtn');
    var backBtn = document.getElementById('listingBackBtn');
    var firmInput = document.getElementById('listingFirm');
    var emailInput = document.getElementById('listingEmail');
    var specializationInput = document.getElementById('listingSpecialization');
    var regionInput = document.getElementById('listingRegion');
    var registrationInput = document.getElementById('listingRegistration');
    var yearsInput = document.getElementById('listingYears');
    var focusAreaInput = document.getElementById('listingFocusArea');
    var linkedinInput = document.getElementById('listingLinkedin');
    var websiteInput = document.getElementById('listingWebsite');
    var submitBtn = document.getElementById('listingBtn');
    var errorEl = document.getElementById('listingError');
    var successEl = document.getElementById('listingSuccess');

    if (!form || !step1 || !step2) return;

    function showError(msg, field) {
      errorEl.textContent = msg;
      errorEl.style.display = 'block';
      if (field) field.focus();
    }

    function clearError() {
      errorEl.style.display = 'none';
      errorEl.textContent = '';
    }

    function goToStep2() {
      step1.hidden = true;
      step2.hidden = false;
      registrationInput.focus();
    }

    function goToStep1() {
      step2.hidden = true;
      step1.hidden = false;
      clearError();
      firmInput.focus();
    }

    backBtn.addEventListener('click', function () {
      goToStep1();
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      clearError();

      // e.submitter tells us which button triggered this submit — Next
      // (step 1 → step 2) or Request a listing (actual send from step 2).
      // Also covers implicit submission (Enter key): the browser still
      // reports a default submit button as e.submitter, and per HTML's
      // implicit-submission algorithm that default is the first submit
      // button in DOM tree order regardless of whether it's `hidden` --
      // nextBtn sits before listingBtn in the DOM. So Enter pressed while
      // on step 2 could resolve e.submitter to nextBtn even though it's
      // hidden. The `!step1.hidden` guard makes this branch correct
      // regardless of how that resolves in a given browser: without it, an
      // Enter-key submit on step 2 would silently re-validate step 1
      // (which passes, since those fields are still filled) and call
      // goToStep2() as a no-op, leaving the visitor stuck on step 2 having
      // submitted nothing, with no visible error.
      var submitter = e.submitter || submitBtn;

      if (submitter === nextBtn && !step1.hidden) {
        var firm = firmInput.value.trim();
        var email = emailInput.value.trim();
        var specialization = specializationInput.value.trim();

        if (!firm) {
          showError('Please enter your firm name.', firmInput);
          return;
        }
        if (!email) {
          showError('Please enter a contact email address.', emailInput);
          return;
        }
        if (!specialization) {
          showError('Please select a specialization.', specializationInput);
          return;
        }

        // BL-ENG-194: step 1 alone is a full, valid lead (firm/email/
        // specialization/region) -- a visitor who abandons before finishing
        // step 2's screening fields would otherwise be lost entirely, since
        // only the step-2 submit below posts to the backend. Fire-and-forget,
        // same pattern as the pageview beacon above: keepalive so it survives
        // the tab closing, errors swallowed, and it must never block or delay
        // the step 1 -> step 2 transition. Honeypot-gated and capped at once
        // per modal-open session (see window.__directoryPartialLeadSent reset
        // in the modal-open handler) so Back-then-Next doesn't double-post.
        if (websiteInput.value.trim() === '' && !window.__directoryPartialLeadSent) {
          window.__directoryPartialLeadSent = true;
          try {
            var region1 = regionInput.value.trim();
            var combinedName1 = ['DIRECTORY: [partial] ' + firm, specialization, region1 ? ('region: ' + region1) : null]
              .filter(Boolean)
              .join(' - ');
            var base1 = (window.JURO_API_URL) || 'http://localhost:3000';
            var q1 = new URLSearchParams(window.location.search);
            fetch(base1 + '/api/v1/leads', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                email: email,
                name: combinedName1,
                source: 'directory-listing',
                consent_version: '2026-08',
                referrer: document.referrer || undefined,
                utm_source: q1.get('utm_source') || undefined,
                utm_medium: q1.get('utm_medium') || undefined,
                utm_campaign: q1.get('utm_campaign') || undefined
              }),
              keepalive: true,
              mode: 'cors',
              credentials: 'omit'
            }).catch(function () {});
          } catch (_) {}
        }

        goToStep2();
        return;
      }

      // Otherwise this is the real submit, from step 2.
      var registration = registrationInput.value.trim();
      var years = yearsInput.value.trim();
      var focusArea = focusAreaInput.value.trim();
      var linkedin = linkedinInput.value.trim();

      if (!registration) {
        showError('Please enter your firm\'s legal entity name / registration status.', registrationInput);
        return;
      }
      if (!years) {
        showError('Please enter years practicing DPDP/GDPR/privacy compliance work.', yearsInput);
        return;
      }
      if (!focusArea) {
        showError('Please select a DPDP/GDPR focus area.', focusAreaInput);
        return;
      }
      if (!linkedin) {
        showError('Please enter a LinkedIn profile URL.', linkedinInput);
        return;
      }
      if (websiteInput.value.trim() !== '') {
        // Honeypot tripped — behave as if it succeeded, do nothing further.
        // Works regardless of step: the field lives outside both step divs
        // and is checked here, at actual-submit time.
        form.style.display = 'none';
        successEl.style.display = 'block';
        return;
      }

      // Re-read step 1's values here too — a step-2-only submit still
      // needs them for the payload.
      var firm2 = firmInput.value.trim();
      var email2 = emailInput.value.trim();
      var specialization2 = specializationInput.value.trim();
      var region = regionInput.value.trim();

      // 'DIRECTORY:' prefix is a stable, greppable marker so directory
      // listing requests can be filtered out of /api/v1/admin/leads without
      // parsing free text — this form's submission count IS the pilot's
      // success metric (BL-MKT directory-pilot row), so it must be countable
      // on its own, not lumped in with the demo/partner-inquiry forms that
      // also currently reuse source: 'demo'.
      var combinedName = ['DIRECTORY: ' + firm2, specialization2, region ? ('region: ' + region) : null]
        .filter(Boolean)
        .join(' - ');

      // Light-screening answers (BL-MKT-100), self-attested and unverified.
      // Screening goes first so it's protected from the 500-char server
      // clip; the real referrer, if any, follows and is what gets
      // truncated in the unlikely event the combined string runs long.
      var screening = 'SCREENING: registration=' + registration +
        ' | years=' + years +
        ' | focus=' + focusArea +
        ' | linkedin=' + linkedin;
      var combinedReferrer = [screening, document.referrer || null]
        .filter(Boolean)
        .join(' :: ');

      submitBtn.disabled = true;
      submitBtn.textContent = 'Sending…';

      var base = (window.JURO_API_URL) || 'http://localhost:3000';
      var q = new URLSearchParams(window.location.search);
      fetch(base + '/api/v1/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email2,
          name: combinedName,
          source: 'directory-listing',
          // 2026-08 supersedes 2026-04 for this form only (BL-MKT-100
          // follow-up) -- checklist.html/dpdp-data-flow-mapper.html/
          // partners.html keep sending 2026-04, unchanged. See
          // juro/src/routes/leads.ts CONSENT_VERSIONS and privacy.html's
          // "What we collect and why" table (both updated in the paired
          // juro backend PR).
          consent_version: '2026-08',
          referrer: combinedReferrer,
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
          submitBtn.textContent = 'Request a listing';
          errorEl.textContent = 'Something went wrong. Please try again or email help@jurocompliant.com.';
          errorEl.style.display = 'block';
        });
    });
  })();
