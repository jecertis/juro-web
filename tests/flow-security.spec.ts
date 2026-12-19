/**
 * Security review S11 and web nits (BL-MKT-133): CSP, session storage, token in the address bar,
 * checkout URL host check, mailto address check, and textContent rendering of scan findings.
 */
import { test, expect, SAMPLE_FINDINGS_RESPONSE } from './fixtures';
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '..');
const FLOW_PAGES = ['account/index.html', 'account/pricing.html', 'account/checkout.html', 'start/index.html'];
const ON = () => { (window as any).JURO_FLOW_V2 = true; };
const INR = (interval: string, base: number, struck: number) => ({ interval, currency: 'INR', base_minor: base, struck_minor: struck, founding: true, plus_gst: true, renewal_needs_otp: false });
const PRICING = {
  returning_customer: false, usd_enabled: false, upgrades_enabled: false, renewal_otp_notice: '', contact_email: 'help@jurocompliant.com',
  one_time: { currency: 'INR', base_minor: 299900, gst_minor: 53982, plus_gst: true, recheck_after_days: 30, credit_window_days: 30 },
  plans: [{ product: 'dpdp', founding_seats_left: 50, options: [INR('monthly', 99900, 149900), INR('annual', 999900, 1499000)] }],
};
const ME = { domain: 'example.com', email: 'a@example.com', scans: [], history: [], entitlement: null };

async function mockFlowApi(page: any, over: any = {}) {
  await page.route('**/api/v1/pageview', (r: any) => r.fulfill({ status: 204, body: '' }));
  await page.route('**/api/v1/flow/pricing', (r: any) => r.fulfill({ json: { ...PRICING, ...over } }));
  await page.route('**/api/v1/flow/me', (r: any) => r.fulfill({ json: ME }));
}

test.describe('flow security (S11)', () => {
  test('SEC1: CSP is enforced by meta on /account/ and /start/, no unsafe-inline for scripts, no inline scripts or handlers', async () => {
    for (const f of FLOW_PAGES) {
      const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
      const m = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/);
      expect(m, f).not.toBeNull();
      const script = (m![1].split(';').map((d) => d.trim()).find((d) => d.startsWith('script-src')) || '');
      // Only the two pages that open Razorpay Checkout may name its script host (checkout.js loads on click).
      expect(script, f).toBe(f.startsWith('account/') ? "script-src 'self' https://checkout.razorpay.com" : "script-src 'self'");
      expect(m![1]).not.toContain("'unsafe-eval'");
      expect(html.indexOf('Content-Security-Policy')).toBeLessThan(html.indexOf('<script'));
      expect(/<script(?![^>]*\ssrc=)[^>]*>/i.test(html), `${f} inline script`).toBe(false);
      expect(/\son[a-z]+\s*=/i.test(html), `${f} inline handler`).toBe(false);
    }
  });

  test('SEC2: pages load and work under the CSP with no violations', async ({ page, siteUrl }) => {
    const bad: string[] = [];
    page.on('console', (m: any) => { if (/Content Security Policy|Refused to/i.test(m.text())) bad.push(m.text()); });
    await page.addInitScript(ON);
    await mockFlowApi(page);
    await page.addInitScript(() => sessionStorage.setItem('juro_session', 't'));
    await page.goto(siteUrl + '/account/');
    await expect(page.locator('main')).toBeVisible();
    await page.goto(siteUrl + '/account/pricing.html');
    await expect(page.locator('#unlock')).toBeVisible();
    await page.goto(siteUrl + '/account/checkout.html');
    await expect(page.locator('.usum')).toBeVisible();
    await page.goto(siteUrl + '/start/');
    await expect(page.locator('main')).toBeVisible();
    expect(bad).toEqual([]);
  });

  test('SEC3: magic-link token is gone from the address bar before the API call; session is in sessionStorage only', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await mockFlowApi(page);
    await page.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('juro_session', 'legacy'); } });
    let urlAtCall = '';
    await page.route('**/api/v1/flow/session', async (r: any) => {
      urlAtCall = r.request().frame().url();
      await r.fulfill({ json: { session_token: 'abc123' } });
    });
    await page.goto(siteUrl + '/account/?token=' + 'a'.repeat(64));
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem('juro_session'))).toBe('abc123');
    expect(urlAtCall).not.toContain('token=');
    expect(page.url()).not.toContain('token=');
    expect(await page.evaluate(() => localStorage.getItem('juro_session'))).toBeNull();
  });
});

test.describe('flow token handling', () => {
  test('SEC3b: with no token and no session the login form shows and no session call is made', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    let called = false;
    await page.route('**/api/v1/flow/session', (r: any) => { called = true; r.fulfill({ json: {} }); });
    await mockFlowApi(page);
    await page.goto(siteUrl + '/account/');
    await expect(page.locator('#login')).toBeVisible();
    expect(called).toBe(false);
  });

  test('SEC3c: an invalid token is rejected by the API and grants no session', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await mockFlowApi(page);
    await page.route('**/api/v1/flow/session', (r: any) => r.fulfill({ status: 401, json: { error: 'invalid_token' } }));
    await page.goto(siteUrl + '/account/?token=' + 'b'.repeat(64));
    await expect(page.locator('#login')).toBeVisible();
    expect(await page.evaluate(() => Object.keys(sessionStorage).length)).toBe(0);
  });
});

test.describe('flow web nits', () => {
  async function subscribe(page: any, siteUrl: string, checkout_url: string) {
    await page.addInitScript(ON);
    await page.addInitScript(() => sessionStorage.setItem('juro_session', 't'));
    await mockFlowApi(page);
    await page.route('**/api/v1/flow/checkout', (r: any) => r.fulfill({ json: { subscription_id: 's1', checkout_url, quote: {}, credit_minor: 0 } }));
    await page.goto(siteUrl + '/account/checkout.html?plan=year');
    await page.locator('.usum').getByRole('button', { name: /Set up autopay/ }).click();
  }

  test('NIT1: checkout navigates to an https razorpay host', async ({ page, siteUrl }) => {
    await page.route('https://rzp.io/**', (r: any) => r.fulfill({ contentType: 'text/html', body: '<title>rzp</title>' }));
    await subscribe(page, siteUrl, 'https://rzp.io/i/abc');
    await page.waitForURL(/^https:\/\/rzp\.io\/i\/abc$/);
  });

  for (const bad of ['https://evil.example/pay', 'http://rzp.io/i/abc', 'https://razorpay.com.evil.example/x', 'https://rzp.io@evil.example/x', 'javascript:alert(1)', '//evil.example']) {
    test(`NIT1: checkout refuses ${bad}`, async ({ page, siteUrl }) => {
      await subscribe(page, siteUrl, bad);
      await expect(page.locator('#cmsg .err')).toContainText('Checkout could not be opened');
      expect(page.url()).toContain('/account/checkout.html');
      await expect(page.locator('.usum').getByRole('button', { name: /Set up autopay/ })).toBeEnabled();
    });
  }

  test('NIT3: Razorpay Checkout opens only for a well-formed key and order id from the API', async ({ page, siteUrl }) => {
    await page.addInitScript(ON);
    await page.addInitScript(() => sessionStorage.setItem('juro_session', 't'));
    await mockFlowApi(page);
    await page.route('**/api/v1/flow/checkout/once', (r: any) => r.fulfill({ json: { order_id: 'x"><img src=x>', key_id: 'rzp_test_aaaaaaaaaa', amount_minor: 353882, currency: 'INR', checkout_url: 'https://evil.example/' } }));
    await page.goto(siteUrl + '/account/checkout.html?plan=once');
    await page.locator('.usum').getByRole('button', { name: /Pay/ }).click();
    await expect(page.locator('#cmsg .err')).toContainText('Checkout could not be opened');
    expect(page.url()).toContain('/account/checkout.html');
  });
});

test.describe('scan findings render as text (main.js)', () => {
  const scan = async (page: any, siteUrl: string) => {
    await page.addInitScript(() => localStorage.setItem('juro_email_provided', '1'));
    await page.goto(siteUrl + '/dpdp/');
    await page.locator('#urlInput').fill('example.com');
    await page.locator('#consentBox').check();
    await page.locator('#scanBtn').click();
  };

  test('XSS1: HTML in API finding fields is shown as text, never parsed', async ({ page, siteUrl, mockApi }) => {
    const P = '<img src=x onerror="window.__xss=1"><b>bold</b>';
    mockApi.respondWith({
      ...SAMPLE_FINDINGS_RESPONSE,
      posture: [{ rule: P, status: 'fail' }],
      findings: [{ id: 'F-1', sev: 'critical', title: P, desc: P, rule: 'DPDP_RAW_ID', location: P, remediation: P }],
    });
    await scan(page, siteUrl);
    await expect(page.locator('#resultsArea')).toBeVisible();
    const card = page.locator('#findingsList .finding-card');
    await expect(card.locator('.finding-title')).toHaveText(P);
    await expect(card.locator('.finding-desc')).toHaveText(P);
    await expect(card.locator('.remediation-box')).toContainText(P);
    await expect(card.locator('.finding-meta-item')).toContainText(P);
    await expect(page.locator('#postureRows .posture-label')).toHaveText(P);
    await expect(page.locator('#findingsList img, #postureRows img, #findingsList b, #postureRows b')).toHaveCount(0);
    await page.evaluate(() => (window as any)._buildPrintReport());
    await expect(page.locator('#prFindingsList img, #prFindingsList b, #prSummary img, #prSummary b')).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).__xss)).toBeUndefined();
  });

  test('XSS2: finding head still toggles, severity class is allowlisted', async ({ page, siteUrl, mockApi }) => {
    mockApi.respondWith({
      ...SAMPLE_FINDINGS_RESPONSE,
      findings: [
        { id: 'F-1', sev: 'critical', title: 'A', desc: 'd', rule: 'DPDP § 5', location: 'x', remediation: 'fix' },
        { id: 'F-2', sev: 'high" onmouseover="alert(1)', title: 'B', desc: 'd', rule: 'DPDP § 5', location: 'x', remediation: 'fix' },
      ],
    });
    await scan(page, siteUrl);
    const second = page.locator('.finding-card[data-fid="F-2"]');
    await expect(second).toBeVisible();
    await expect(second).toHaveClass(/finding-card medium/);
    await second.locator('.finding-head').click();
    await expect(second.locator('.finding-body')).toHaveClass(/open/);
  });
});
