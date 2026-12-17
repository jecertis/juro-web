/**
 * Flow v2 feature flag (BL-MKT-133). window.JURO_FLOW_V2 defaults false:
 * the site behaves as before. With it on: homepage doors go to /start/, the
 * pricing page shows INR checkout only, USD shows "Email us", yearly plans
 * carry the OTP line, upgrades stay hidden. API calls are UI-only mocks; the
 * real checkout path is covered by the backend end-to-end run (P4).
 */
import { test, expect } from './fixtures';

const opt = (interval: string, currency: string, base: number, founding = true) =>
  ({ interval, currency, base_minor: base, founding, plus_gst: currency === 'INR' });
const PRICING = {
  returning_customer: false,
  plans: [
    { product: 'soc2', founding_seats_left: 50, options: [opt('monthly', 'USD', 4900), opt('annual', 'USD', 49000)] },
    { product: 'dpdp', founding_seats_left: 50, options: [opt('monthly', 'INR', 499900), opt('annual', 'INR', 4999000)] },
    { product: 'both', founding_seats_left: 50, options: [
      opt('monthly', 'INR', 799900), opt('annual', 'INR', 7999000), opt('monthly', 'USD', 8900), opt('annual', 'USD', 89000)] },
  ],
};
const ON = () => { (window as any).JURO_FLOW_V2 = true; };

async function mockPricing(page: any) {
  await page.route('**/api/v1/flow/pricing', (r: any) => r.fulfill({ json: PRICING }));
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

  test('FF7: flag on, OTP renewal line shows on yearly only', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await mockPricing(page);
    await page.goto(siteUrl + '/account/pricing.html');
    await expect(page.locator('#otpNote')).toBeHidden();
    await page.locator('#ty').click();
    await expect(page.locator('#otpNote')).toBeVisible();
    await expect(page.locator('#otpNote')).toContainText('Rs 15,000');
    await expect(page.locator('#otpNote')).toContainText('OTP');
    await page.locator('#tm').click();
    await expect(page.locator('#otpNote')).toBeHidden();
  });

  test('FF8: pricing copy has no timers or scarcity wording', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await mockPricing(page);
    await page.goto(siteUrl + '/account/pricing.html');
    await expect(page.locator('#plan-dpdp')).toBeVisible();
    await expect(page.locator('main')).not.toContainText(/hurry|ends (today|soon|tonight)|countdown|last chance|only \d+ (left|remaining)/i);
  });
});
