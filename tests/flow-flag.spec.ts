/**
 * Flow v2 feature flag (BL-MKT-133). window.JURO_FLOW_V2 defaults false:
 * the site behaves as before. With it on: homepage doors go to /start/, the
 * pricing page shows INR checkout only, USD shows "Email us", yearly plans
 * carry the OTP line, upgrades stay hidden. API calls are UI-only mocks; the
 * real checkout path is covered by the backend end-to-end run (P4).
 */
import { test, expect } from './fixtures';

const OTP = 'Renewals above Rs 15,000 need your approval. Your bank asks you to confirm each charge on this plan with an OTP.';
const opt = (interval: string, currency: string, base: number, founding = true, otp = false) =>
  ({ interval, currency, base_minor: base, founding, plus_gst: currency === 'INR', renewal_needs_otp: otp });
const PRICING: any = {
  returning_customer: false,
  usd_enabled: true,
  upgrades_enabled: false,
  renewal_otp_notice: OTP,
  contact_email: 'help@jurocompliant.com',
  plans: [
    { product: 'soc2', founding_seats_left: 50, options: [opt('monthly', 'USD', 4900), opt('annual', 'USD', 49000)] },
    { product: 'dpdp', founding_seats_left: 50, options: [opt('monthly', 'INR', 499900), opt('annual', 'INR', 4999000, true, true)] },
    { product: 'both', founding_seats_left: 50, options: [
      opt('monthly', 'INR', 799900), opt('annual', 'INR', 7999000, true, true), opt('monthly', 'USD', 8900), opt('annual', 'USD', 89000)] },
  ],
};
const ON = () => { (window as any).JURO_FLOW_V2 = true; };

async function mockPricing(page: any, over: any = {}) {
  await page.route('**/api/v1/flow/pricing', (r: any) => r.fulfill({ json: { ...PRICING, ...over } }));
  await page.route('**/api/v1/pageview', (r: any) => r.fulfill({ status: 204, body: '' }));
}

test.describe('flow v2 flag', () => {
  test('FF1: flag off, homepage doors and notes are unchanged', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/');
    await expect(page.locator('#door-dpdp')).toHaveAttribute('href', '/dpdp/');
    await expect(page.locator('#door-soc2')).toHaveAttribute('href', '/soc2/');
    await expect(page.locator('#flowNote')).toBeHidden();
  });

  test('FF2: flag off, /start/ and /account/ send visitors to the old pages', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/start/?type=soc2');
    await page.waitForURL(/\/soc2\/$/);
    await page.goto(siteUrl + '/start/?type=dpdp');
    await page.waitForURL(/\/dpdp\/$/);
    await page.goto(siteUrl + '/account/pricing.html');
    await page.waitForURL(/\/pricing\.html$/);
    await page.goto(siteUrl + '/account/');
    await page.waitForURL(new RegExp('^' + siteUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/$'));
  });

  test('FF3: flag off, the scan box on /dpdp/ still runs the on-page scanner', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/dpdp/');
    await page.locator('#urlInput').fill('example.com');
    await page.locator('#urlInput').press('Enter');
    await page.waitForTimeout(300);
    expect(new URL(page.url()).pathname).toBe('/dpdp/');
  });

  test('FF4: flag on, homepage doors go to /start/ and the login note shows', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await page.goto(siteUrl + '/');
    await expect(page.locator('#door-dpdp')).toHaveAttribute('href', '/start/?type=dpdp');
    await expect(page.locator('#door-soc2')).toHaveAttribute('href', '/start/?type=soc2');
    await expect(page.locator('#flowNote')).toBeVisible();
  });

  test('FF5: flag on, scan box on /soc2/ forwards to /start/', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await page.goto(siteUrl + '/soc2/');
    await page.locator('#urlInput').fill('example.com');
    await page.locator('#urlInput').press('Enter');
    await page.waitForURL(/\/start\/\?type=soc2&domain=example\.com$/);
  });

  test('FF5b: flag on, a hostile scan-box value never leaks into the /start/ URL', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await page.goto(siteUrl + '/dpdp/');
    await page.locator('#urlInput').fill('javascript:alert(1)//&type=soc2');
    await page.locator('#urlInput').press('Enter');
    await page.waitForURL(/\/start\/\?type=dpdp$/);
    expect(new URL(page.url()).origin).toBe(new URL(siteUrl).origin);
  });

  test('FF5c: flag off, /start/ ignores a hostile type value and lands on /dpdp/', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/start/?type=' + encodeURIComponent('//evil.example'));
    await page.waitForURL(/\/dpdp\/$/);
    expect(new URL(page.url()).origin).toBe(new URL(siteUrl).origin);
  });

  test('FF6: flag on, pricing: INR plans get checkout, SOC 2 USD says Email us, + GST kept', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await mockPricing(page);
    await page.goto(siteUrl + '/account/pricing.html');
    const dpdp = page.locator('#plan-dpdp');
    await expect(dpdp.getByRole('button', { name: 'Subscribe to DPDP' })).toBeVisible();
    await expect(dpdp.locator('.price')).toContainText('+ GST');
    const soc2 = page.locator('#plan-soc2');
    await expect(soc2.getByRole('button')).toHaveCount(0);
    await expect(soc2.getByRole('link', { name: 'Email us' })).toHaveAttribute('href', /^mailto:help@jurocompliant\.com/);
    const both = page.locator('#plan-both');
    await expect(both.getByRole('button', { name: 'Subscribe to both' })).toBeVisible();
    await both.locator('select.cur').selectOption('USD');
    await expect(page.locator('#plan-both').getByRole('button')).toHaveCount(0);
    await expect(page.locator('#plan-both').getByRole('link', { name: 'Email us' })).toBeVisible();
  });

  test('FF7: flag on, OTP notice comes from the API and shows only on options that need it', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await mockPricing(page);
    await page.goto(siteUrl + '/account/pricing.html');
    await expect(page.locator('#otpNote')).toHaveCount(0);
    await expect(page.locator('#plans .otp')).toHaveCount(0);
    await page.locator('#ty').click();
    await expect(page.locator('#plan-dpdp .otp')).toHaveText(OTP);
    await expect(page.locator('#plan-both .otp')).toHaveText(OTP);
    await page.locator('#tm').click();
    await expect(page.locator('#plans .otp')).toHaveCount(0);
  });

  test('FF7b: monthly option flagged renewal_needs_otp shows the notice (Both list over Rs 15,000)', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    const both = { product: 'both', founding_seats_left: 0, options: [opt('monthly', 'INR', 1399900, false, true), opt('annual', 'INR', 7999000, true, true)] };
    await mockPricing(page, { plans: [PRICING.plans[1], both] });
    await page.goto(siteUrl + '/account/pricing.html');
    await expect(page.locator('#plan-both .otp')).toHaveText(OTP);
    await expect(page.locator('#plan-dpdp .otp')).toHaveCount(0);
  });

  test('FF7c: contact_only product shows Email us, no price, no checkout', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await mockPricing(page, { plans: [{ product: 'soc2', founding_seats_left: 50, options: [], contact_only: true }, PRICING.plans[1], PRICING.plans[2]], usd_enabled: false });
    await page.goto(siteUrl + '/account/pricing.html');
    const soc2 = page.locator('#plan-soc2');
    await expect(soc2.getByRole('button')).toHaveCount(0);
    await expect(soc2.getByRole('link', { name: 'Email us' })).toHaveAttribute('href', /^mailto:help@jurocompliant\.com/);
    await expect(soc2).not.toContainText('Not available');
  });

  test('FF7d: upgrade UI needs both the site flag and the API upgrades_enabled', async ({ page, siteUrl }) => {
    const entitled = { entitlement: { active: true, product: 'dpdp', frameworks: ['dpdp'], status: 'active', period_end: '2027-01-17T00:00:00Z', cancelled: false, interval: 'monthly', amount_minor: 499900, currency: 'INR', founding: true }, scans: [], history: [] };
    const run = async (siteFlag: boolean, apiFlag: boolean) => {
      await page.addInitScript(([f]: any) => { (window as any).JURO_FLOW_V2 = true; (window as any).JURO_FLOW_UPGRADES = f; sessionStorage.setItem('juro_session', 't'); }, [siteFlag]);
      await mockPricing(page, { upgrades_enabled: apiFlag });
      await page.route('**/api/v1/flow/me', (r: any) => r.fulfill({ json: entitled }));
      await page.goto(siteUrl + '/account/pricing.html');
      await expect(page.locator('#plan-dpdp')).toContainText('Your current plan');
    };
    await run(true, false);
    await expect(page.getByRole('button', { name: 'Upgrade to both' })).toHaveCount(0);
    await expect(page.locator('#plan-both')).toContainText('handled by email');
  });

  test('FF7e: upgrade button shows when site flag and API flag are both true', async ({ page, siteUrl }) => {
    const entitled = { entitlement: { active: true, product: 'dpdp', frameworks: ['dpdp'], status: 'active', period_end: '2027-01-17T00:00:00Z', cancelled: false, interval: 'monthly', amount_minor: 499900, currency: 'INR', founding: true }, scans: [], history: [] };
    await page.addInitScript(() => { (window as any).JURO_FLOW_V2 = true; (window as any).JURO_FLOW_UPGRADES = true; sessionStorage.setItem('juro_session', 't'); });
    await mockPricing(page, { upgrades_enabled: true });
    await page.route('**/api/v1/flow/me', (r: any) => r.fulfill({ json: entitled }));
    await page.goto(siteUrl + '/account/pricing.html');
    await expect(page.getByRole('button', { name: 'Upgrade to both' })).toBeVisible();
  });

  test('FF7f: API upgrades_enabled true but site flag off keeps upgrades hidden', async ({ page, siteUrl }) => {
    const entitled = { entitlement: { active: true, product: 'dpdp', frameworks: ['dpdp'], status: 'active', period_end: '2027-01-17T00:00:00Z', cancelled: false, interval: 'monthly', amount_minor: 499900, currency: 'INR', founding: true }, scans: [], history: [] };
    await page.addInitScript(() => { (window as any).JURO_FLOW_V2 = true; sessionStorage.setItem('juro_session', 't'); });
    await mockPricing(page, { upgrades_enabled: true });
    await page.route('**/api/v1/flow/me', (r: any) => r.fulfill({ json: entitled }));
    await page.goto(siteUrl + '/account/pricing.html');
    await expect(page.locator('#plan-dpdp')).toContainText('Your current plan');
    await expect(page.getByRole('button', { name: 'Upgrade to both' })).toHaveCount(0);
  });

  test('FF9: dashboard shows the past_due renewal notice as a banner', async ({ page, siteUrl }) => {
    const NOTICE = 'Your renewal is waiting for your approval. Your access continues while we retry.';
    await page.addInitScript(() => { (window as any).JURO_FLOW_V2 = true; sessionStorage.setItem('juro_session', 't'); });
    await mockPricing(page);
    await page.route('**/api/v1/flow/me', (r: any) => r.fulfill({ json: {
      domain: 'example.com', email: 'a@example.com', scans: [], history: [],
      entitlement: { active: true, product: 'dpdp', frameworks: ['dpdp'], status: 'past_due', period_end: '2027-01-17T00:00:00Z', cancelled: false, interval: 'monthly', amount_minor: 499900, currency: 'INR', founding: true, renewal_pending: true, renewal_notice: NOTICE } } }));
    await page.goto(siteUrl + '/account/');
    await expect(page.locator('.renewal-notice')).toHaveText(NOTICE);
  });

  test('FF10: /pricing.html subscription CTAs go to checkout only with the flag on', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/pricing.html');
    const hrefs = await page.locator('.pricing-card a.pricing-cta').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
    expect(hrefs.some((h) => (h || '').includes('/account/pricing.html'))).toBe(false);
  });

  test('FF10b: flag on, trust-report CTAs link to checkout; service CTAs keep email', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await page.goto(siteUrl + '/pricing.html');
    const soc2 = page.locator('.pricing-card', { hasText: 'SOC 2 trust report' });
    test.skip((await soc2.count()) === 0, 'trust-report cards arrive with the legal-pages PR');
    await expect(soc2.locator('a.pricing-cta')).toHaveAttribute('href', '/account/pricing.html?product=soc2#plan-soc2');
    await expect(page.locator('.pricing-card', { hasText: 'DPDP trust report' }).locator('a.pricing-cta')).toHaveAttribute('href', '/account/pricing.html?product=dpdp#plan-dpdp');
    await expect(page.locator('.pricing-card').filter({ has: page.locator('.pricing-tier', { hasText: /^DPDP \+ SOC 2$/ }) }).locator('a.pricing-cta')).toHaveAttribute('href', '/account/pricing.html#plan-both');
    await expect(page.locator('.pricing-card', { hasText: 'DPDP readiness check' }).locator('a.pricing-cta')).toHaveAttribute('href', /^mailto:/);
  });

  test('FF8: pricing copy has no timers or scarcity wording', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await mockPricing(page);
    await page.goto(siteUrl + '/account/pricing.html');
    await expect(page.locator('#plan-dpdp')).toBeVisible();
    await expect(page.locator('main')).not.toContainText(/hurry|ends (today|soon|tonight)|countdown|last chance|only \d+ (left|remaining)/i);
  });
  // ---- flow v2 contract after juro#362: /flow/start only mails a link, the free scan starts at /flow/session ----
  const noisy = async (page: any) => { await page.route('**/api/v1/pageview', (r: any) => r.fulfill({ status: 204, body: '' })); await page.route('**/api/v1/scan-event', (r: any) => r.fulfill({ status: 204, body: '' })); };
  const fillStart = async (page: any, siteUrl: string) => {
    await page.addInitScript(ON);
    await noisy(page);
    await page.goto(siteUrl + '/start/?type=dpdp&domain=example.com');
    await page.locator('#email').fill('a@example.com');
    await page.locator('#go').click();
  };

  test('FF11: start shows a neutral check-your-email message and never polls', async ({ page, siteUrl }) => {
    const calls: string[] = [];
    await page.route('**/api/v1/flow/**', (r: any) => { calls.push(r.request().method() + ' ' + new URL(r.request().url()).pathname); r.fulfill({ json: { status: 'link_sent' } }); });
    await fillStart(page, siteUrl);
    await expect(page.locator('#status h1')).toHaveText('Check your email for a login link');
    await expect(page.locator('#status')).not.toContainText(/already|existing|free scan has/i);
    await page.waitForTimeout(2500);
    expect(calls).toEqual(['POST /api/v1/flow/start']);
    await expect(page.locator('#scanModal')).toHaveCount(0);
  });

  test('FF12: start handles 429 politely and lets the visitor retry', async ({ page, siteUrl }) => {
    await page.route('**/api/v1/flow/start', (r: any) => r.fulfill({ status: 429, json: { error: 'too_many_requests' } }));
    await fillStart(page, siteUrl);
    await expect(page.locator('#msg .err')).toContainText('Too many requests');
    await expect(page.locator('#go')).toBeEnabled();
  });

  test('FF13: account runs the scan animation while free_scan is scanning and finishes only when done', async ({ page, siteUrl }) => {
    await page.addInitScript(() => { (window as any).JURO_FLOW_V2 = true; sessionStorage.setItem('juro_session', 't'); });
    await mockPricing(page);
    let n = 0;
    const base = { domain: 'example.com', email: 'a@example.com', scans: [], history: [], entitlement: { active: false, frameworks: [] }, rescans: { used: 0, limit: 10 }, enquiries: [] };
    await page.route('**/api/v1/flow/me', (r: any) => { n++; r.fulfill({ json: { ...base, free_scan: n < 3 ? 'scanning' : null } }); });
    await page.goto(siteUrl + '/account/');
    await expect(page.locator('#scanModal')).toHaveClass(/is-open/);
    await expect(page.locator('#scanModal .step')).toHaveCount(6);
    await expect(page.locator('#scanModal .step.is-done')).toHaveCount(0);
    await expect(page.locator('#scanModal .step-label').nth(2)).toHaveText('Collect Signals');
    await expect(page.locator('#factCard')).toBeHidden();
    await expect(page.locator('#scanModal')).not.toHaveClass(/is-open/, { timeout: 10000 });
    expect(n).toBeGreaterThanOrEqual(3);
  });

  for (const [fw, label, fact] of [['dpdp', 'Check Data Collection', true], ['soc2', 'Headers', false]] as const) {
    test(`FF13-${fw}: account shows ${fw} step labels${fact ? ' and the did-you-know card' : ', no facts card'} when free_scan_framework is set`, async ({ page, siteUrl }) => {
      await page.addInitScript(() => { (window as any).JURO_FLOW_V2 = true; sessionStorage.setItem('juro_session', 't'); });
      await mockPricing(page);
      let n = 0;
      const base = { domain: 'example.com', email: 'a@example.com', scans: [], history: [], entitlement: { active: false, frameworks: [] }, rescans: { used: 0, limit: 10 }, enquiries: [] };
      await page.route('**/api/v1/flow/me', (r: any) => { n++; r.fulfill({ json: { ...base, free_scan: n < 3 ? 'scanning' : null, free_scan_framework: n < 3 ? fw : null } }); });
      await page.goto(siteUrl + '/account/');
      await expect(page.locator('#scanModal')).toHaveClass(/is-open/);
      await expect(page.locator('#scanModal .step-label').nth(2)).toHaveText(label);
      if (fact) { await expect(page.locator('#factCard')).toBeVisible(); await expect(page.locator('#factText')).not.toBeEmpty(); }
      else await expect(page.locator('#factCard')).toBeHidden();
      await expect(page.locator('#scanModal')).not.toHaveClass(/is-open/, { timeout: 10000 });
    });
  }

  test('FF14: account shows a failed state with retry guidance, no animation', async ({ page, siteUrl }) => {
    await page.addInitScript(() => { (window as any).JURO_FLOW_V2 = true; sessionStorage.setItem('juro_session', 't'); });
    await mockPricing(page);
    await page.route('**/api/v1/flow/me', (r: any) => r.fulfill({ json: { domain: 'example.com', email: 'a@example.com', scans: [], history: [], entitlement: { active: false, frameworks: [] }, rescans: { used: 0, limit: 10 }, enquiries: [], free_scan: 'failed', free_scan_framework: 'dpdp' } }));
    await page.goto(siteUrl + '/account/');
    await expect(page.locator('#dash .err')).toContainText('did not finish');
    await expect(page.locator('#dash .err')).toContainText('free run was not used');
    await expect(page.locator('#scanModal')).not.toHaveClass(/is-open/);
  });

  test('FF15: session exchange shows the 3-logins message on login_limit_reached', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await noisy(page);
    await page.route('**/api/v1/flow/session', (r: any) => r.fulfill({ status: 403, json: { error: 'login_limit_reached' } }));
    await page.goto(siteUrl + '/account/?token=' + 'a'.repeat(64));
    await expect(page.locator('#lmsg .err')).toContainText('3 logins');
    expect(await page.evaluate(() => sessionStorage.getItem('juro_session'))).toBeNull();
  });
});
