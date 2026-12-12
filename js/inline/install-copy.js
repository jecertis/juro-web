  // Copy install command to clipboard
  const copyBtn = document.getElementById('copyBtn');
  const cmdEl = document.getElementById('installCmd');
  if (copyBtn && cmdEl) {
    copyBtn.addEventListener('click', () => {
      navigator.clipboard.writeText(cmdEl.textContent.trim()).then(() => {
        copyBtn.textContent = 'Copied';
        setTimeout(() => { copyBtn.textContent = 'Copy'; }, 2000);
      }).catch(() => {});
    });
  }
