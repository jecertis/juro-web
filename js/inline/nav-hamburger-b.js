  // Mobile nav hamburger
  const btn = document.getElementById('navHamburger');
  const drawer = document.getElementById('mobileNavDrawer');
  if (btn && drawer) {
    btn.addEventListener('click', () => {
      const open = drawer.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', open);
    });
  }
