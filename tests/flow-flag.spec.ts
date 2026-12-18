/**
 * Flow v2 feature flag (BL-MKT-133). window.JURO_FLOW_V2 defaults false:
 * the site behaves as before. With it on: homepage doors go to /start/, the
 * pricing page shows INR checkout only, USD shows "Email us", yearly plans
 * carry the OTP line, upgrades stay hidden. API calls are UI-only mocks; the
 * real checkout path is covered by the backend end-to-end run (P4).
 */
import { test, expect } from './fixtures';

const OTP = 'Renewals above Rs 15,000 need your approval. Your bank asks you to confirm each charge on this plan with an OTP.';
const opt = (interval: string, base: number, struck: number | null, founding = true, otp = false) =>
  ({ interval, currency: 'INR', base_minor: base, struck_minor: founding ? struck : null, founding, plus_gst: true, renewal_needs_otp: otp });
const planOf = (product: string, left = 50, founding = true) => ({ product, founding_seats_left: left, options: [
  opt('monthly', founding ? 99900 : 149900, 149900, founding), opt('annual', founding ? 999900 : 1499000, 1499000, founding, !founding)] });
const PRICING: any = {
  returning_customer: false,
  usd_enabled: false,
  upgrades_enabled: false,
  renewal_otp_notice: OTP,
  contact_email: 'help@jurocompliant.com',
  one_time: { currency: 'INR', base_minor: 299900, gst_minor: 53982, plus_gst: true, recheck_after_days: 30, credit_window_days: 30 },
  onetime_credit: null,
  plans: [planOf('soc2'), planOf('dpdp')],
  gst_states: [{ code: '07', name: 'Delhi' }, { code: '27', name: 'Maharashtra' }, { code: '29', name: 'Karnataka' }],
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
    await page.goto(siteUrl + '/account/checkout.html?plan=once');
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

  test('FF6: unlock section matches the approved mockup: Project card first, then Yearly (default), Monthly, One-time; no project prices', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await mockPricing(page);
    await page.goto(siteUrl + '/account/pricing.html');
    const sec = page.locator('#unlock');
    await expect(sec).toContainText('UNLOCK YOUR REPORT');
    await expect(sec.getByRole('heading', { level: 2 })).toHaveText('What to fix, plus a signed report you can send to buyers');
    const cards = sec.locator('.ucard');
    await expect(cards).toHaveCount(4);
    await expect(cards.nth(0)).toContainText('Project, done with you');
    await expect(cards.nth(0)).toContainText('MOST COMPLETE');
    await expect(cards.nth(0)).toContainText('By quote');
    await expect(cards.nth(0)).toContainText('DPDP readiness or SOC 2 Type 1. Priced after a short call.');
    await expect(cards.nth(0).getByRole('link', { name: 'Talk to us' })).toHaveAttribute('href', /^\/account\/\?enquiry=dpdp_assessment$/);
    await expect(cards.nth(0).getByRole('radio')).toHaveCount(0);
    await expect(cards.nth(1)).toContainText('Yearly');
    await expect(cards.nth(1)).toContainText('BEST VALUE');
    await expect(cards.nth(1).getByRole('radio')).toHaveAttribute('aria-checked', 'true');
    await expect(cards.nth(1).locator('s')).toHaveText('\u20B914,990');
    await expect(cards.nth(1)).toContainText('\u20B99,999');
    await expect(cards.nth(1)).toContainText('Founding price, first 50. About \u20B9833 a month.');
    await expect(cards.nth(1).getByRole('link', { name: 'Choose yearly' })).toHaveAttribute('href', '/start/?type=dpdp');
    await expect(cards.nth(2).locator('s')).toHaveText('\u20B91,499');
    await expect(cards.nth(2)).toContainText('Cancel any time.');
    await expect(cards.nth(2).getByRole('link', { name: 'Choose monthly' })).toHaveAttribute('href', '/start/?type=dpdp');
    await expect(cards.nth(3)).toContainText('\u20B92,999');
    await expect(cards.nth(3)).toContainText('Just this scan. No monitoring.');
    await expect(cards.nth(3).locator('s')).toHaveCount(0);
    await expect(cards.nth(3).getByRole('link', { name: 'Buy once' })).toHaveAttribute('href', '/start/?type=dpdp');
    await expect(sec.locator('.usum')).toHaveCount(0);
    await expect(sec).not.toContainText(/11,988|40,000|1,50,000|\$|USD|DPDP \+ SOC 2/);
    await expect(sec).toContainText('Report prices per domain, + GST');
    await expect(sec).toContainText('Paid securely with Razorpay: UPI, cards, netbanking. Founding monthly price for the first 50 customers: 50 of 50 left. Bought the one-time report? Subscribe within 30 days: 3 months free on monthly, or \u20B92,999 off your first year.');
  });

  test('FF6b: eight feature rows on every card; project ticks the two project-only rows and not monitoring; SVG labels', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await mockPricing(page);
    await page.goto(siteUrl + '/account/pricing.html');
    const rows = ['What to fix, finding by finding', 'Signed PDF report', 'One re-check after 30 days', 'Monthly re-scan and score history', 'Change alerts when something breaks', 'A current signed report to share with buyers', 'Our team does the readiness work with you', 'SOC 2 report from an independent CPA firm'];
    // columns: project, yearly, monthly, one-time
    const ticks = [[1, 1, 1, 0, 0, 0, 1, 1], [1, 1, 1, 1, 1, 1, 0, 0], [1, 1, 1, 1, 1, 1, 0, 0], [1, 1, 1, 0, 0, 0, 0, 0]];
    for (let c = 0; c < 4; c++) {
      const li = page.locator('.ucard').nth(c).locator('.ufeat li');
      await expect(li).toHaveCount(8);
      for (let i = 0; i < 8; i++) {
        await expect(li.nth(i)).toContainText(rows[i]);
        await expect(li.nth(i).locator('svg')).toHaveAttribute('aria-label', ticks[c][i] ? 'Included' : 'Not included');
      }
    }
  });

  const authed = async (page: any, me: any = {}) => {
    await page.addInitScript(() => { (window as any).JURO_FLOW_V2 = true; sessionStorage.setItem('juro_session', 't'); });
    await page.route('**/api/v1/flow/me', (r: any) => r.fulfill({ json: { domain: 'example.com', email: 'a@example.com', scans: [], history: [], entitlement: { active: false, frameworks: [] }, ...me } }));
  };

  test('FF6c: checkout page shows GST 18% and the exact totals for each plan; pay button copy follows; plan param preselects', async ({ page, siteUrl }) => {
    await authed(page);
    await mockPricing(page);
    await page.goto(siteUrl + '/account/checkout.html');
    const sum = page.locator('.usum');
    await expect(page.locator('h1')).toHaveText('Checkout');
    await expect(page.locator('#forline')).toContainText('Report for example.com. The invoice comes from JeCertis Private Limited with GST.');
    await expect(page.locator('#coPlans [aria-checked=true]')).toContainText('Yearly');
    await expect(sum).toContainText('GST 18%');
    await expect(sum).toContainText('\u20B911,798.82');
    await expect(sum.getByRole('button')).toHaveText('Set up autopay: \u20B911,798.82 / yr');
    await page.locator('#coPlans [data-kind=month]').click();
    await expect(sum).toContainText('\u20B91,178.82');
    await expect(sum.getByRole('button')).toHaveText('Set up autopay: \u20B91,178.82 / mo');
    expect(page.url()).toContain('plan=month');
    await page.locator('#coPlans [data-kind=once]').click();
    await expect(sum).toContainText('\u20B93,538.82');
    await expect(sum.getByRole('button')).toHaveText('Pay \u20B93,538.82');
    await expect(sum).toContainText('Terms');
    await expect(sum.getByRole('link', { name: 'Refund policy' })).toHaveAttribute('href', '/refund-policy');
    await page.goto(siteUrl + '/account/checkout.html?plan=once&fw=soc2');
    await expect(page.locator('#coPlans [aria-checked=true]')).toContainText('One-time report');
    await expect(sum).toContainText('(SOC 2)');
  });

  test('FF6i: signed in, card buttons go to the checkout page with plan and framework preselected', async ({ page, siteUrl }) => {
    await authed(page);
    await mockPricing(page);
    await page.goto(siteUrl + '/account/pricing.html?product=dpdp');
    const hrefs = () => page.locator('.ucard a.ucta').evaluateAll((a) => a.map((x) => x.getAttribute('href')));
    expect(await hrefs()).toEqual(['/account/?enquiry=dpdp_assessment', '/account/checkout.html?plan=year&fw=dpdp', '/account/checkout.html?plan=month&fw=dpdp', '/account/checkout.html?plan=once&fw=dpdp']);
    await page.locator('.unlock .toggle button', { hasText: 'SOC 2' }).click();
    expect((await hrefs())[3]).toBe('/account/checkout.html?plan=once&fw=soc2');
    await page.getByRole('link', { name: 'Choose monthly' }).click();
    await page.waitForURL(/\/account\/checkout\.html\?plan=month&fw=soc2$/);
    await expect(page.locator('#coPlans [aria-checked=true]')).toContainText('Monthly');
  });

  test('FF6g: checkout billing is exactly company name, GSTIN and state (all optional); the invoice email is read-only text', async ({ page, siteUrl }) => {
    await authed(page);
    await mockPricing(page);
    await page.goto(siteUrl + '/account/checkout.html');
    await expect(page.locator('#coEmail')).toHaveText('a@example.com');
    await expect(page.locator('main input')).toHaveCount(2);
    await expect(page.locator('main select')).toHaveCount(1);
    await expect(page.locator('main textarea')).toHaveCount(0);
    await expect(page.getByLabel('Company name')).toBeVisible();
    await expect(page.getByLabel('GSTIN (optional, for input credit)')).toBeVisible();
    await expect(page.getByLabel('State')).toBeVisible();
    await expect(page.locator('#coGst')).toContainText('Need a GST invoice? Add your business details');
    await expect(page.locator('.co-remove')).toBeHidden();
  });

  // Fake GSTINs that pass the GSTN mod-36 check (AAAAA0000A is not a real PAN).
  const G27 = '27AAAAA0000A1Z2', G07 = '07AAAAA0000A1Z4';
  async function billingPage(page: any, siteUrl: string, me: any = {}, url = '/account/checkout.html') {
    await authed(page, me);
    await mockPricing(page);
    const seen: { body: any; events: string[]; logs: string[]; posts: number } = { body: undefined, events: [], logs: [], posts: 0 };
    page.on('console', (m: any) => seen.logs.push(m.text()));
    await page.route('**/api/v1/scan-event', (r: any) => { seen.events.push(r.request().postData() || ''); r.fulfill({ status: 204, body: '' }); });
    await page.route('https://rzp.io/**', (r: any) => r.fulfill({ contentType: 'text/html', body: '<title>rzp</title>' }));
    await page.route('**/api/v1/flow/checkout', (r: any) => { seen.posts++; seen.body = JSON.parse(r.request().postData() || '{}'); r.fulfill({ json: { subscription_id: 's1', checkout_url: 'https://rzp.io/i/x', quote: {}, credit_minor: 0 } }); });
    await page.goto(siteUrl + url);
    await expect(page.locator('#coPay')).toBeVisible();
    return seen;
  }
  const payBtn = (page: any) => page.locator('#coPay');

  test('FF6j: a valid GSTIN is uppercased, picks the state, is sent in the POST body, and leaks nowhere else', async ({ page, siteUrl }) => {
    const seen = await billingPage(page, siteUrl);
    await page.getByLabel('Company name').fill('Acme Test Pvt Ltd');
    await page.getByLabel('GSTIN (optional, for input credit)').fill(G27.toLowerCase());
    await expect(page.getByLabel('GSTIN (optional, for input credit)')).toHaveValue(G27);
    await expect(page.getByLabel('State')).toHaveValue('27');
    await payBtn(page).click();
    await page.waitForURL(/rzp\.io/);
    expect(seen.body).toEqual({ product: 'dpdp', interval: 'annual', currency: 'INR', billing: { company_name: 'Acme Test Pvt Ltd', gstin: G27, state: '27' } });
    expect(page.url()).not.toContain(G27);
    expect(seen.events.join('|')).not.toMatch(/Acme|AAAAA0000A/);
    expect(seen.logs.join('|')).not.toMatch(/Acme|AAAAA0000A/);
    await page.goBack();
    expect(await page.evaluate(() => JSON.stringify(Object.assign({}, localStorage)) + JSON.stringify(Object.assign({}, sessionStorage)))).not.toMatch(/Acme|AAAAA0000A/);
  });

  test('FF6k: a GSTIN with a bad check character blocks the order with an inline message; a wrong state does the same', async ({ page, siteUrl }) => {
    const seen = await billingPage(page, siteUrl);
    await page.getByLabel('Company name').fill('Acme Test Pvt Ltd');
    await page.getByLabel('GSTIN (optional, for input credit)').fill('27AAAAA0000A1Z3');
    await payBtn(page).click();
    await expect(page.locator('#coerr-gstin')).toContainText('does not pass the check');
    await expect(page.getByLabel('GSTIN (optional, for input credit)')).toHaveAttribute('aria-invalid', 'true');
    await page.getByLabel('GSTIN (optional, for input credit)').fill('27AAAAA0000A1Z');
    await payBtn(page).click();
    await expect(page.locator('#coerr-gstin')).toContainText('15 characters');
    await page.getByLabel('GSTIN (optional, for input credit)').fill(G27);
    await page.getByLabel('State').selectOption('07');
    await payBtn(page).click();
    await expect(page.locator('#coerr-state')).toContainText('does not match the first two digits');
    expect(seen.posts).toBe(0);
    await page.getByLabel('State').selectOption('27');
    await payBtn(page).click();
    await page.waitForURL(/rzp\.io/);
    expect(seen.posts).toBe(1);
  });

  test('FF6l: company name only is allowed (no GSTIN, no state sent); nothing typed sends no billing key', async ({ page, siteUrl }) => {
    const seen = await billingPage(page, siteUrl);
    await page.getByLabel('Company name').fill('Acme Test Pvt Ltd');
    await payBtn(page).click();
    await page.waitForURL(/rzp\.io/);
    expect(seen.body.billing).toEqual({ company_name: 'Acme Test Pvt Ltd' });
    const again = await billingPage(page, siteUrl);
    await payBtn(page).click();
    await page.waitForURL(/rzp\.io/);
    expect('billing' in again.body).toBe(false);
  });

  test('FF6m: saved details prefill; unchanged they are re-sent; Remove saved details sends billing null', async ({ page, siteUrl }) => {
    const me = { billing: { company_name: 'Saved Co Pvt Ltd', gstin: G07, state: '07', state_name: 'Delhi' } };
    const seen = await billingPage(page, siteUrl, me);
    await expect(page.getByLabel('Company name')).toHaveValue('Saved Co Pvt Ltd');
    await expect(page.getByLabel('GSTIN (optional, for input credit)')).toHaveValue(G07);
    await expect(page.getByLabel('State')).toHaveValue('07');
    await page.getByRole('button', { name: 'Remove saved details' }).click();
    await expect(page.getByLabel('Company name')).toHaveValue('');
    await expect(page.locator('.co-removed')).toContainText('removed when you pay');
    await payBtn(page).click();
    await page.waitForURL(/rzp\.io/);
    expect(seen.body.billing).toBeNull();
  });

  test('FF6n: one-time sends billing to /flow/checkout/once', async ({ page, siteUrl }) => {
    await authed(page);
    await mockPricing(page);
    let body: any;
    await page.route('**/api/v1/flow/checkout/once', (r: any) => { body = JSON.parse(r.request().postData() || '{}'); r.fulfill({ status: 409, json: { error: 'already_purchased' } }); });
    await page.goto(siteUrl + '/account/checkout.html?plan=once');
    await page.getByLabel('Company name').fill('Acme Test Pvt Ltd');
    await page.getByLabel('GSTIN (optional, for input credit)').fill(G27);
    await payBtn(page).click();
    await expect(page.locator('#cmsg .err')).toContainText('already bought');
    expect(body).toEqual({ framework: 'dpdp', billing: { company_name: 'Acme Test Pvt Ltd', gstin: G27, state: '27' } });
  });

  test('FF6o: server billing error codes show next to the right field, never as raw codes', async ({ page, siteUrl }) => {
    await authed(page);
    await mockPricing(page);
    const cases: [string, string, string][] = [
      ['gstin_invalid_checksum', '#coerr-gstin', 'does not pass the check'],
      ['gstin_invalid_format', '#coerr-gstin', '15 characters'],
      ['gstin_state_mismatch', '#coerr-state', 'does not match'],
      ['billing_state_invalid', '#coerr-state', 'Choose the state'],
      ['billing_company_invalid', '#coerr-company', 'business name'],
      ['billing_incomplete', '#coerr-gstin', 'needs the business name'],
      ['billing_invalid', '#coerr-top', 'could not read the billing details'],
    ];
    let code = '';
    await page.route('**/api/v1/flow/checkout', (r: any) => r.fulfill({ status: 400, json: { error: code } }));
    await page.goto(siteUrl + '/account/checkout.html');
    await page.getByLabel('Company name').fill('Acme Test Pvt Ltd');
    for (const [c, sel, text] of cases) {
      code = c;
      await payBtn(page).click();
      await expect(page.locator(sel)).toContainText(text);
      await expect(page.locator('main')).not.toContainText(c);
      await expect(payBtn(page)).toBeEnabled();
    }
  });

  test('FF6h: checkout without a session sends the visitor to /start/', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await mockPricing(page);
    await page.goto(siteUrl + '/account/checkout.html?fw=soc2');
    await page.waitForURL(/\/start\/\?type=soc2$/);
  });

  test('FF6d: after seat 50 the list price is shown with no strike and no founding copy', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await mockPricing(page, { plans: [planOf('soc2', 0, false), planOf('dpdp', 0, false)] });
    await page.goto(siteUrl + '/account/pricing.html');
    await expect(page.locator('#unlock s')).toHaveCount(0);
    await expect(page.locator('#unlock')).not.toContainText('Founding');
    await expect(page.locator('#unlock')).not.toContainText('founding places');
    await expect(page.locator('.ucard').nth(1)).toContainText('\u20B914,990');
  });

  test('FF6e: framework toggle switches DPDP and SOC 2 at the same price; ?product=both lands on DPDP', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await mockPricing(page);
    await page.goto(siteUrl + '/account/pricing.html?product=both');
    await expect(page.locator('.unlock .toggle button[aria-pressed=true]')).toHaveText('DPDP');
    await page.locator('.unlock .toggle button', { hasText: 'SOC 2' }).click();
    await expect(page.locator('.ucard.project a')).toHaveAttribute('href', '/account/?enquiry=soc2_type1');
    await expect(page.locator('.ucard').nth(1)).toContainText('\u20B99,999');
  });

  test('FF6f: onetime_credit from the API shows the credit note', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await mockPricing(page, { onetime_credit: { credit_base_minor: 299900, credit_gst_minor: 53982, plus_gst: true, free_months_if_monthly: 3, expires_at: '2027-01-10T00:00:00Z' } });
    await page.goto(siteUrl + '/account/pricing.html');
    await expect(page.locator('#unlock .note')).toContainText('3 months free on monthly, or \u20B92,999 off your first year');
    await authed(page);
    await page.goto(siteUrl + '/account/checkout.html');
    await expect(page.locator('.usum')).toContainText('\u20B98,260.00');
    await expect(page.locator('.usum')).toContainText('-\u20B92,999.00');
    await page.locator('#coPlans [data-kind=month]').click();
    await expect(page.locator('.usum')).toContainText('First 3 months free');
  });

  test('FF7: OTP notice comes from the API and shows only on options that need it (yearly list)', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await mockPricing(page, { plans: [planOf('soc2', 0, false), planOf('dpdp', 0, false)] });
    await authed(page);
    await page.goto(siteUrl + '/account/checkout.html');
    await expect(page.locator('.usum .otp')).toHaveText(OTP);
    await page.locator('#coPlans [data-kind=month]').click();
    await expect(page.locator('.usum .otp')).toHaveCount(0);
  });

  test('FF7c: missing plan shows not available, no checkout', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await mockPricing(page, { plans: [] });
    await page.goto(siteUrl + '/account/pricing.html');
    await expect(page.locator('.ucard[data-kind=year] button.ucta')).toBeDisabled();
    await authed(page);
    await page.goto(siteUrl + '/account/checkout.html');
    await expect(page.locator('.usum').getByRole('button')).toBeDisabled();
  });

  test('FF7d: an active subscriber sees the current plan, not the unlock cards', async ({ page, siteUrl }) => {
    const entitled = { entitlement: { active: true, product: 'dpdp', frameworks: ['dpdp'], status: 'active', period_end: '2027-01-17T00:00:00Z', cancelled: false, interval: 'monthly', amount_minor: 99900, currency: 'INR', founding: true }, scans: [], history: [] };
    await page.addInitScript(() => { (window as any).JURO_FLOW_V2 = true; sessionStorage.setItem('juro_session', 't'); });
    await mockPricing(page);
    await page.route('**/api/v1/flow/me', (r: any) => r.fulfill({ json: entitled }));
    await page.goto(siteUrl + '/account/pricing.html');
    await expect(page.locator('#current')).toContainText('Your current plan');
    await expect(page.locator('.ucard')).toHaveCount(0);
  });

  test('FF7g: one-time click fires flow_onetime_clicked and posts the framework', async ({ page, siteUrl }) => {
    await page.addInitScript(() => { (window as any).JURO_FLOW_V2 = true; sessionStorage.setItem('juro_session', 't'); });
    await mockPricing(page);
    await page.route('**/api/v1/flow/me', (r: any) => r.fulfill({ json: { domain: 'example.com', email: 'a@example.com', scans: [{ framework: 'soc2', scanned_at: '2026-12-17 10:00:00' }], history: [], entitlement: { active: false, frameworks: [] } } }));
    const events: string[] = [];
    await page.route('**/api/v1/scan-event', (r: any) => { events.push(r.request().postData() || ''); r.fulfill({ status: 204, body: '' }); });
    let body = '';
    await page.route('**/api/v1/flow/checkout/once', (r: any) => { body = r.request().postData() || ''; r.fulfill({ status: 409, json: { error: 'already_purchased' } }); });
    await page.goto(siteUrl + '/account/checkout.html?plan=once&fw=soc2');
    await page.locator('.usum').getByRole('button', { name: /Pay/ }).click();
    await expect(page.locator('#cmsg .err')).toContainText('already bought');
    expect(JSON.parse(body)).toEqual({ framework: 'soc2' });
    expect(events.join('|')).toContain('flow_onetime_clicked');
  });

  const FIND = [{ sev: 'high', title: 'No cookie banner', desc: 'No cookie banner', rule: 'r1' }];
  const scan = (over: any) => ({ framework: 'dpdp', kind: 'free', scanned_at: '2026-12-17 10:00:00', demo: false, score: { value: 40, of: 100, kind: 'score' }, findings: FIND, locked: ['what_to_fix', 'rescan', 'signed_report'], ...over });
  const dashMe = (scans: any[], extra: any = {}) => ({ domain: 'example.com', email: 'a@example.com', free_scan: 'done', scans, history: [], enquiries: [], rescans: { used: 0, limit: 10 }, entitlement: { active: false, frameworks: [] }, ...extra });

  test('FF16: dashboard paywall shows the unlock section with the Project card and no project prices', async ({ page, siteUrl }) => {
    await page.addInitScript(() => { (window as any).JURO_FLOW_V2 = true; sessionStorage.setItem('juro_session', 't'); });
    await mockPricing(page);
    await page.route('**/api/v1/flow/me', (r: any) => r.fulfill({ json: dashMe([scan({})]) }));
    await page.goto(siteUrl + '/account/');
    await expect(page.locator('#unlock-dpdp .ucard')).toHaveCount(4);
    await expect(page.locator('#unlock-dpdp .ucard.project')).toContainText('By quote');
    await expect(page.locator('main')).not.toContainText(/40,000|1,50,000|40k|1\.5L/);
    await page.locator('#unlock-dpdp .ucard.project button').click();
    await expect(page.locator('dialog.enq')).toBeVisible();
    await expect(page.locator('dialog.enq')).not.toContainText(/\u20B9\s?\d/);
  });

  test('FF17: one-time purchase unlocks fixes and report, shows the re-check date, offers subscribe only', async ({ page, siteUrl }) => {
    await page.addInitScript(() => { (window as any).JURO_FLOW_V2 = true; sessionStorage.setItem('juro_session', 't'); });
    await mockPricing(page, { onetime_credit: { credit_base_minor: 299900, credit_gst_minor: 53982, plus_gst: true, free_months_if_monthly: 3, expires_at: '2027-01-10T00:00:00Z' } });
    const fixed = [{ ...FIND[0], remediation: 'Add a consent banner' }];
    await page.route('**/api/v1/flow/me', (r: any) => r.fulfill({ json: dashMe([scan({ findings: fixed, locked: ['rescan'], one_time_unlocked: true })], { one_time: [{ purchase_id: 'o1', framework: 'dpdp', paid_at: '2026-12-17 10:00:00', audit_ids: ['a'], recheck: { available_at: '2027-01-16 10:00:00', used: false, available_now: false } }] }) }) );
    await page.goto(siteUrl + '/account/');
    await expect(page.locator('.fix')).toContainText('Add a consent banner');
    await expect(page.getByRole('button', { name: 'Download signed report (PDF)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Use your re-check' })).toBeDisabled();
    await expect(page.locator('.scan')).toContainText('Your re-check opens on');
    await expect(page.locator('#unlock-dpdp .ucard')).toHaveCount(3);
    await expect(page.locator('#unlock-dpdp .note')).toContainText('3 months free on monthly');
  });

  test('FF9: dashboard shows the past_due renewal notice as a banner', async ({ page, siteUrl }) => {
    const NOTICE = 'Your renewal is waiting for your approval. Your access continues while we retry.';
    await page.addInitScript(() => { (window as any).JURO_FLOW_V2 = true; sessionStorage.setItem('juro_session', 't'); });
    await mockPricing(page);
    await page.route('**/api/v1/flow/me', (r: any) => r.fulfill({ json: {
      domain: 'example.com', email: 'a@example.com', scans: [], history: [],
      entitlement: { active: true, product: 'dpdp', frameworks: ['dpdp'], status: 'past_due', period_end: '2027-01-17T00:00:00Z', cancelled: false, interval: 'monthly', amount_minor: 99900, currency: 'INR', founding: true, renewal_pending: true, renewal_notice: NOTICE } } }));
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
    await expect(soc2.locator('a.pricing-cta')).toHaveAttribute('href', '/account/pricing.html?product=soc2#unlock');
    await expect(page.locator('.pricing-card', { hasText: 'DPDP trust report' }).locator('a.pricing-cta')).toHaveAttribute('href', '/account/pricing.html?product=dpdp#unlock');
    await expect(page.locator('.pricing-card').filter({ has: page.locator('.pricing-tier', { hasText: /^DPDP \+ SOC 2$/ }) }).locator('a.pricing-cta')).toHaveAttribute('href', '/account/pricing.html#unlock');
    await expect(page.locator('.pricing-card', { hasText: 'DPDP readiness check' }).locator('a.pricing-cta')).toHaveAttribute('href', /^mailto:/);
  });

  test('FF8: pricing copy has no timers or scarcity wording', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await mockPricing(page);
    await page.goto(siteUrl + '/account/pricing.html');
    await expect(page.locator('#unlock')).toBeVisible();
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
