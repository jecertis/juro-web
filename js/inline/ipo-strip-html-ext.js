if (!['localhost', '127.0.0.1'].includes(window.location.hostname) && window.location.pathname.endsWith('.html')) {
  window.location.replace(window.location.pathname.slice(0, -5) + window.location.search + window.location.hash);
}
