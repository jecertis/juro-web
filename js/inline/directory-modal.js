  // Get listed modal — native <dialog>, opened by the top-center CTA.
  (function () {
    var openBtn = document.getElementById('openListingModalBtn');
    var modal = document.getElementById('listingModal');
    var closeBtn = document.getElementById('listingModalClose');
    if (!openBtn || !modal || typeof modal.showModal !== 'function') return;

    openBtn.addEventListener('click', function () {
      // Reset to step 1 on every open, so closing mid-step-2 and reopening
      // doesn't strand the visitor on a step they can't easily back out of.
      var step1 = document.getElementById('listingStep1');
      var step2 = document.getElementById('listingStep2');
      if (step1 && step2) {
        step2.hidden = true;
        step1.hidden = false;
      }
      // BL-ENG-194: also reset the partial-lead-sent flag on every open, so
      // a fresh modal session can send its own step-1-abandon capture. Lives
      // on window since the modal-open handler and the form's submit
      // handler are separate IIFEs below.
      window.__directoryPartialLeadSent = false;
      modal.showModal();
    });
    closeBtn.addEventListener('click', function () {
      modal.close();
    });
    // Click on the ::backdrop lands as a click on the <dialog> itself.
    modal.addEventListener('click', function (e) {
      if (e.target === modal) modal.close();
    });
  })();
