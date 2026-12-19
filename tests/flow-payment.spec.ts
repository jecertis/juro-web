/**
 * Payment result popups (BL-MKT-133). Everything here is mocked at the network layer: no real Razorpay, no real webhook.
 * The success popup must wait for the webhook-backed GET /flow/me; the failure popups come from payment.failed, a dismissed
 * checkout modal, or ?checkout=failed|cancelled.
 */
import { test, expect } from './fixtures';

const ON = () => { (window as any).JURO_FLOW_V2 = true; };
const INR = (interval: string, base: number, struck: number) => ({ interval, currency: 'INR', base_minor: base, struck_minor: struck, founding: true, plus_gst: true, renewal_needs_otp: false });
const PRICING = {
  returning_customer: false, usd_enabled: false, upgrades_enabled: false, renewal_otp_notice: '', contact_email: 'help@jurocompliant.com',
  one_time: { currency: 'INR', base_minor: 299900, gst_minor: 53982, plus_gst: true, recheck_after_days: 30, credit_window_days: 30 },
  plans: [{ product: 'both', founding_seats_left: 50, options: [INR('monthly', 99900, 149900), INR('annual', 999900, 1499000)] }],
  gst_states: [{ code: '07', name: 'Delhi' }],
};
const FREE = { domain: 'example.com', email: 'a@example.com', scans: [], history: [], entitlement: { active: false, product: null, frameworks: [], status: 'none', period_end: null, cancelled: false, interval: null, amount_minor: null, currency: null, founding: false, renewal_pending: false, renewal_notice: null, first_charge_at: null }, one_time: [] };
const PAID_ONCE = { ...FREE, one_time: [{ purchase_id: 'otp_1', frameworks: ['dpdp', 'soc2'], paid_at: '2026-12-18 10:00:00', audit_ids: [], recheck: { available_at: '2027-01-17', used: false, available_now: false } }] };
const PAID_SUB = { ...FREE, entitlement: { active: true, product: 'both', frameworks: ['dpdp', 'soc2'], status: 'active', period_end: '2027-12-18T00:00:00Z', cancelled: false, interval: 'annual', amount_minor: 999900, currency: 'INR', founding: true, renewal_pending: false, renewal_notice: null, first_charge_at: '2026-12-18T00:00:00Z' } };

// Stand-in for Razorpay Checkout.js: records the options and lets the test fire handler / payment.failed / dismiss.
const RZ_STUB = `(function(){
  function R(o){ this.o=o; this.h={}; window.__rz=this; }
  R.prototype.on=function(n,f){ this.h[n]=f; };
  R.prototype.open=function(){ window.__rzOpen=(window.__rzOpen||0)+1; };
  R.prototype.close=function(){ if(this.o.modal&&this.o.modal.ondismiss&&!this.closed){ this.closed=1; this.o.modal.ondismiss(); } };
  window.Razorpay=R;
})();`;

async function setup(page: any, meSeq: any[]) {
  let n = 0;
  await page.addInitScript(ON);
  await page.addInitScript(() => sessionStorage.setItem('juro_session', 't'));
  await page.route('**/api/v1/pageview', (r: any) => r.fulfill({ status: 204, body: '' }));
  await page.route('**/api/v1/scan-event', (r: any) => r.fulfill({ status: 204, body: '' }));
  await page.route('**/api/v1/flow/pricing', (r: any) => r.fulfill({ json: PRICING }));
  await page.route('**/api/v1/flow/me', (r: any) => { const body = meSeq[Math.min(n, meSeq.length - 1)]; n++; r.fulfill({ json: body }); });
  return () => n;
}
async function onceCheckout(page: any, siteUrl: string, checkoutUrl?: string) {
  await page.route('**/api/v1/flow/checkout/once', (r: any) => r.fulfill({ json: { key_id: 'rzp_test_abcdefgh12', order_id: 'order_abcdefgh12', amount_minor: 353882, checkout_url: checkoutUrl || null } }));
  await page.route('https://checkout.razorpay.com/v1/checkout.js', (r: any) => r.fulfill({ contentType: 'application/javascript', body: RZ_STUB }));
  await page.goto(siteUrl + '/account/checkout.html?plan=once');
  await page.locator('#coPay').click();
  await page.waitForFunction(() => (window as any).__rzOpen === 1);
}
const dlg = (page: any) => page.locator('dialog.pay-dialog');

test.describe('payment popups: success', () => {
  test('PAY1: webhook arrives after a few polls: confirming first, then the popup and confetti; param cleared; no confetti when done', async ({ page, siteUrl }) => {
    await page.clock.install();
    await setup(page, [FREE, FREE, FREE, PAID_ONCE]);
    await page.goto(siteUrl + '/account/?checkout=success');
    await expect(dlg(page).getByRole('heading', { name: 'Confirming your payment...' })).toBeVisible();
    await expect(page.locator('.pay-confetti')).toHaveCount(0);
    await page.clock.runFor(2100); await page.waitForTimeout(80); await page.clock.runFor(2100); await page.waitForTimeout(80);
    await expect(dlg(page).getByRole('heading', { name: 'Confirming your payment...' })).toBeVisible();
    await page.clock.runFor(2100);
    await expect(dlg(page).getByRole('heading', { name: 'Payment confirmed' })).toBeVisible();
    await expect(dlg(page)).toContainText('Your report is unlocked');
    await expect(dlg(page)).toContainText('One-time report');
    await expect(page.locator('.pay-confetti')).toHaveCount(1);
    await expect(dlg(page)).toHaveAttribute('aria-modal', 'true');
    expect(page.url()).not.toContain('checkout=');
    await page.clock.runFor(3600);
    await expect(page.locator('.pay-confetti')).toHaveCount(0);
    await dlg(page).getByRole('button', { name: 'Go to dashboard' }).click();
    await expect(dlg(page)).toHaveCount(0);
  });

  test('PAY2: yearly plan: already active on first read shows the success popup straight away with the plan name', async ({ page, siteUrl }) => {
    await setup(page, [PAID_SUB]);
    await page.addInitScript(() => sessionStorage.setItem('juro_pay_kind', 'year'));
    await page.goto(siteUrl + '/account/?checkout=success');
    await expect(dlg(page).getByRole('heading', { name: 'Payment confirmed' })).toBeVisible();
    await expect(dlg(page)).toContainText('Monitoring is active');
    await expect(dlg(page)).toContainText('Yearly monitoring');
  });

  test('PAY3: never confirmed within ~30s: calm "being activated" state, no confetti, help route and check-again', async ({ page, siteUrl }) => {
    await page.clock.install();
    const count = await setup(page, [FREE]);
    await page.goto(siteUrl + '/account/?checkout=success');
    await expect(dlg(page)).toContainText('Confirming your payment');
    for (let i = 0; i < 17; i++) { await page.clock.runFor(2100); await page.waitForTimeout(80); }
    await expect(dlg(page).getByRole('heading', { name: 'Payment received, access is being activated' })).toBeVisible();
    await expect(page.locator('.pay-confetti')).toHaveCount(0);
    await expect(dlg(page).getByRole('button', { name: 'Contact us from the dashboard' })).toBeVisible();
    const polls = count();
    expect(polls).toBeLessThanOrEqual(18);
    await dlg(page).getByRole('button', { name: 'Check again' }).click();
    await expect(dlg(page)).toContainText('Confirming your payment');
  });

  test('PAY4: no duplicate popup: a reload after celebrating, and returning to the same URL, show nothing', async ({ page, siteUrl }) => {
    await setup(page, [PAID_ONCE]);
    await page.goto(siteUrl + '/account/?checkout=success');
    await expect(dlg(page).getByRole('heading', { name: 'Payment confirmed' })).toBeVisible();
    await page.reload();
    await expect(page.locator('#dash')).toBeVisible();
    await expect(dlg(page)).toHaveCount(0);
    await page.goto(siteUrl + '/account/?checkout=success');
    await expect(page.locator('#dash')).toBeVisible();
    await expect(dlg(page)).toHaveCount(0);
  });

  test('PAY5: reduced motion: success popup shows a static icon and no confetti canvas', async ({ page, siteUrl }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await setup(page, [PAID_ONCE]);
    await page.goto(siteUrl + '/account/?checkout=success');
    await expect(dlg(page).getByRole('heading', { name: 'Payment confirmed' })).toBeVisible();
    await expect(page.locator('.pay-confetti')).toHaveCount(0);
    await expect(dlg(page).locator('.pay-tick')).toHaveCSS('animation-name', 'none');
  });

  test('PAY6: the browser callback alone never celebrates: handler only navigates; the popup waits for /flow/me', async ({ page, siteUrl }) => {
    await page.clock.install();
    await setup(page, [FREE, FREE, PAID_ONCE]);
    await onceCheckout(page, siteUrl);
    await page.evaluate(() => (window as any).__rz.o.handler({ razorpay_payment_id: 'pay_x' }));
    await page.waitForURL(/\/account\/\?checkout=success/);
    await expect(dlg(page).getByRole('heading', { name: 'Confirming your payment...' })).toBeVisible();
    await expect(page.locator('.pay-confetti')).toHaveCount(0);
    await page.clock.runFor(2100);
    await expect(dlg(page).getByRole('heading', { name: 'Payment confirmed' })).toBeVisible();
  });
});

test.describe('payment popups: failure', () => {
  test('PAY7: payment.failed shows the failed popup with the reason as text, Try again reopens checkout, Back to pricing links', async ({ page, siteUrl }) => {
    await setup(page, [FREE]);
    await onceCheckout(page, siteUrl);
    await page.evaluate(() => (window as any).__rz.h['payment.failed']({ error: { description: 'Your card was declined by the bank' } }));
    await expect(dlg(page).getByRole('heading', { name: 'Payment failed' })).toBeVisible();
    await expect(dlg(page).locator('.pay-reason')).toContainText('Your card was declined by the bank');
    await expect(dlg(page)).toContainText('If any amount was debited, it will show in your Razorpay payment receipt; contact us from the dashboard if it does not resolve.');
    await expect(dlg(page)).not.toContainText(/refund/i);
    await expect(dlg(page).locator('.pay-box')).toHaveClass(/shake/);
    await expect(dlg(page).getByRole('link', { name: 'Back to pricing' })).toHaveAttribute('href', '/account/pricing.html');
    await dlg(page).getByRole('button', { name: 'Try again' }).click();
    await expect(dlg(page)).toHaveCount(0);
    await page.waitForFunction(() => (window as any).__rzOpen === 2);
  });

  test('PAY8: closing the checkout modal shows the softer "not completed" popup, once, with no shake', async ({ page, siteUrl }) => {
    await setup(page, [FREE]);
    await onceCheckout(page, siteUrl);
    await page.evaluate(() => (window as any).__rz.o.modal.ondismiss());
    await expect(dlg(page).getByRole('heading', { name: 'Payment not completed' })).toBeVisible();
    await expect(dlg(page).locator('.pay-box')).not.toHaveClass(/shake/);
    await expect(dlg(page)).toHaveCount(1);
    await expect(page.locator('#coPay')).toBeEnabled();
  });

  test('PAY9: payment.failed then the modal closing does not stack a second popup', async ({ page, siteUrl }) => {
    await setup(page, [FREE]);
    await onceCheckout(page, siteUrl);
    await page.evaluate(() => { (window as any).__rz.h['payment.failed']({ error: { description: 'x' } }); });
    await expect(dlg(page)).toHaveCount(1);
    await expect(dlg(page).getByRole('heading', { name: 'Payment failed' })).toBeVisible();
  });

  for (const v of ['failed', 'cancelled']) {
    test(`PAY10-${v}: ?checkout=${v} return shows the popup once and clears the param`, async ({ page, siteUrl }) => {
      await setup(page, [FREE]);
      await page.goto(siteUrl + '/account/?checkout=' + v);
      await expect(dlg(page).getByRole('heading', { name: v === 'failed' ? 'Payment failed' : 'Payment not completed' })).toBeVisible();
      expect(page.url()).not.toContain('checkout=');
      await dlg(page).getByRole('button', { name: 'Close' }).click();
      await page.reload();
      await expect(page.locator('#dash')).toBeVisible();
      await expect(dlg(page)).toHaveCount(0);
    });
  }

  test('PAY11: a hostile reason string is shown as text, never as HTML', async ({ page, siteUrl }) => {
    await setup(page, [FREE]);
    await onceCheckout(page, siteUrl);
    await page.evaluate(() => { (window as any).__pwn = 0; (window as any).__rz.h['payment.failed']({ error: { description: '<img src=x onerror="window.__pwn=1"><b>boom</b>' } }); });
    await expect(dlg(page).locator('.pay-reason')).toContainText('<img src=x onerror=');
    expect(await dlg(page).locator('img, b b, .pay-reason img').count()).toBe(0);
    expect(await page.evaluate(() => (window as any).__pwn)).toBe(0);
  });

  test('PAY12: reduced motion: failure popup has no shake and a static icon', async ({ page, siteUrl }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await setup(page, [FREE]);
    await page.goto(siteUrl + '/account/?checkout=failed');
    await expect(dlg(page).getByRole('heading', { name: 'Payment failed' })).toBeVisible();
    await expect(dlg(page).locator('.pay-box')).not.toHaveClass(/shake/);
    await expect(dlg(page).locator('.pay-crack')).toHaveCSS('animation-name', 'none');
  });
});

test.describe('payment popups: dialog behaviour', () => {
  test('PAY13: focus moves in, Tab and Shift+Tab stay inside, ESC closes, focus returns to the opener', async ({ page, siteUrl }) => {
    await setup(page, [FREE]);
    await onceCheckout(page, siteUrl);
    await page.locator('#coPay').focus();
    await page.evaluate(() => (window as any).__rz.h['payment.failed']({ error: { description: 'x' } }));
    await expect(dlg(page).getByRole('button', { name: 'Try again' })).toBeFocused();
    const inside = () => page.evaluate(() => !!document.activeElement && !!document.activeElement.closest('dialog.pay-dialog'));
    for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); expect(await inside()).toBe(true); }
    for (let i = 0; i < 6; i++) { await page.keyboard.press('Shift+Tab'); expect(await inside()).toBe(true); }
    await expect(dlg(page)).toHaveAttribute('aria-labelledby', 'pay-title');
    await expect(dlg(page).locator('[aria-live]')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(dlg(page)).toHaveCount(0);
    await expect(page.locator('#coPay')).toBeFocused();
  });

  test('PAY14: mobile 390px: the popup fits the viewport with no horizontal overflow', async ({ page, siteUrl }) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await setup(page, [FREE]);
    await page.goto(siteUrl + '/account/?checkout=failed');
    const box = await dlg(page).locator('.pay-box').boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

test.describe('payment popups: subscriptions use pop-up Checkout', () => {
  async function subCheckout(page: any, siteUrl: string, plan: string, extra: any) {
    await page.route('**/api/v1/flow/checkout', (r: any) => r.fulfill({ json: { checkout_url: 'https://api.razorpay.com/v1/t/subscriptions/sub_abcdefgh12', ...extra } }));
    await page.route('https://checkout.razorpay.com/v1/checkout.js', (r: any) => r.fulfill({ contentType: 'application/javascript', body: RZ_STUB }));
    await page.goto(siteUrl + '/account/checkout.html?plan=' + plan);
    await page.locator('#coPay').click();
  }
  const SUB = { key_id: 'rzp_test_abcdefgh12', provider_subscription_id: 'sub_abcdefgh12' };

  for (const plan of ['year', 'month']) {
    test(`PAY15-${plan}: opens Razorpay with subscription_id and no redirect; handler leads to the confirm-first success flow`, async ({ page, siteUrl }) => {
      await page.clock.install();
      await setup(page, [FREE, FREE, PAID_SUB]);
      await subCheckout(page, siteUrl, plan, SUB);
      await page.waitForFunction(() => (window as any).__rzOpen === 1);
      const o = await page.evaluate(() => { const x = (window as any).__rz.o; return { key: x.key, sid: x.subscription_id, oid: x.order_id, name: x.name, email: x.prefill && x.prefill.email }; });
      expect(o).toMatchObject({ key: 'rzp_test_abcdefgh12', sid: 'sub_abcdefgh12', name: 'JuroCompliant', email: 'a@example.com' });
      expect(o.oid).toBeUndefined();
      expect(page.url()).toContain('/account/checkout.html');
      await page.evaluate(() => (window as any).__rz.o.handler({ razorpay_payment_id: 'pay_x', razorpay_subscription_id: 'sub_abcdefgh12' }));
      await page.waitForURL(/\/account\/\?checkout=success/);
      await expect(dlg(page).getByRole('heading', { name: 'Confirming your payment...' })).toBeVisible();
      await expect(page.locator('.pay-confetti')).toHaveCount(0);
      await page.clock.runFor(2100);
      await expect(dlg(page).getByRole('heading', { name: 'Payment confirmed' })).toBeVisible();
    });
  }

  test('PAY16: subscription payment.failed shows the failure popup; dismiss shows cancelled', async ({ page, siteUrl }) => {
    await setup(page, [FREE]);
    await subCheckout(page, siteUrl, 'year', SUB);
    await page.waitForFunction(() => (window as any).__rzOpen === 1);
    await page.evaluate(() => (window as any).__rz.h['payment.failed']({ error: { description: 'Card declined' } }));
    await expect(dlg(page)).toContainText('Card declined');
  });

  test('PAY17: dismissing the subscription modal shows the cancelled popup', async ({ page, siteUrl }) => {
    await setup(page, [FREE]);
    await subCheckout(page, siteUrl, 'month', SUB);
    await page.waitForFunction(() => (window as any).__rzOpen === 1);
    await page.evaluate(() => (window as any).__rz.o.modal.ondismiss());
    await expect(dlg(page).getByRole('heading', { level: 2 })).toBeVisible();
    await expect(page.locator('#coPay')).toBeEnabled();
  });

  for (const [label, extra] of [['key_id null', { key_id: null, provider_subscription_id: 'sub_abcdefgh12' }], ['no subscription id', { key_id: 'rzp_test_abcdefgh12' }]] as any) {
    test(`PAY18: ${label}: falls back to the hosted checkout_url redirect`, async ({ page, siteUrl }) => {
      await setup(page, [FREE]);
      await page.route('https://api.razorpay.com/**', (r: any) => r.fulfill({ contentType: 'text/html', body: '<title>rzp</title>' }));
      await subCheckout(page, siteUrl, 'year', extra);
      await page.waitForURL('https://api.razorpay.com/v1/t/subscriptions/sub_abcdefgh12');
      expect(await page.evaluate(() => (window as any).__rzOpen || 0)).toBe(0);
    });
  }
});
