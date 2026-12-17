// Deploy-time configuration. Railway or CI overwrites this file
// with the correct API URL. For local dev, the fallback in
// jurocompliant.html uses http://localhost:3000.
if (!['localhost', '127.0.0.1'].includes(window.location.hostname)) {
  window.JURO_API_URL = 'https://api.jurocompliant.com';
}

// Subscription flow v2 (BL-MKT-133). One flag for the whole flow: homepage scan
// box to /start/, the paywalled "What to fix", /account/ and the subscribe
// buttons. Keep false until the backend PAYMENTS_ENABLED is switched on, and
// switch both on the same day. With false the site behaves as it did before.
if (window.JURO_FLOW_V2 === undefined) window.JURO_FLOW_V2 = false;
// Mid-term plan upgrades (credit notes). Stays false until a CA approves the
// GST credit-note format. Only read when JURO_FLOW_V2 is true.
if (window.JURO_FLOW_UPGRADES === undefined) window.JURO_FLOW_UPGRADES = false;
