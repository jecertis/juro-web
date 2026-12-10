/**
 * Homepage two-door entry and /dpdp/ hub (BL-MKT-125).
 * Homepage: DPDP door is live, SOC 2 door is live (links /soc2/, no price). /dpdp/ carries the scanner and its own canonical.
 */
import { test, expect } from './fixtures';

test.describe('home — two-choice entry', () => {
  test('HD1: homepage has two choice links, to /dpdp/ and /soc2/', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/');
    await expect(page.locator('a.choice')).toHaveCount(2);
    await expect(page.locator('a.choice').nth(0)).toHaveAttribute('href', '/dpdp/');
    await expect(page.locator('a.choice').nth(0)).toContainText('Indian companies: audit your DPDP trust');
    await expect(page.locator('a.choice').nth(1)).toHaveAttribute('href', '/soc2/');
    await expect(page.locator('a.choice').nth(1)).toContainText('Selling to US companies: check your SOC 2 trust');
  });

  test('HD2: SOC 2 choice keeps the CPA disclaimer, shows no price, no coming-soon pill', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/');
    await expect(page.locator('#door-soc2')).not.toContainText(/[₹€$]\s?\d/);
    await expect(page.locator('body')).toContainText('does not issue SOC 2 reports');
    await expect(page.locator('body')).not.toContainText(/coming soon/i);
  });

  test('HD10: homepage shows the static evidence excerpt with four rows and the caption', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/');
    await expect(page.locator('.soc2-row')).toHaveCount(4);
    await expect(page.locator('[data-signal="security_txt"] .soc2-pill')).toHaveText('Not observed');
    await expect(page.locator('[data-signal="https_enforced"] .soc2-chip')).toHaveText('CC6.7');
    await expect(page.locator('body')).toContainText('scanned 10 Dec 2026. We show our own gaps too.');
  });

  test('HD8: utm params on / are carried onto the /dpdp/ links', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/?utm_source=linkedin&utm_medium=social&utm_campaign=x');
    await expect(page.locator('a.choice').first()).toHaveAttribute('href', /^\/dpdp\/\?utm_source=linkedin/);
  });

  test('HD9: old homepage scanner anchors (/#scan) forward to /dpdp/ with query and hash', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/?utm_source=x#scan');
    await page.waitForURL(/\/dpdp\/\?utm_source=x#scan$/);
    await expect(page.locator('#urlInput')).toBeVisible();
  });

  test('HD3: homepage no longer hosts the scanner', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/');
    await expect(page.locator('#urlInput')).toHaveCount(0);
  });

  test('HD4: homepage copy makes no GDPR/DORA scanning claim', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/');
    const text = await page.locator('body').innerText();
    expect(text).not.toMatch(/DORA|GDPR/);
  });
});

test.describe('dpdp hub', () => {
  test('HD5: /dpdp/ hosts the scanner and has its own canonical', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/dpdp/');
    await expect(page.locator('#urlInput')).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://jurocompliant.com/dpdp/');
  });

  test('HD6: /dpdp/ links to existing DPDP assets', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/dpdp/');
    for (const href of ['/dpdp-data-flow-mapper', '/dpdp-technical-evidence-handbook', '/checklist', '/blog/dpdp-rules-2025-explained']) {
      await expect(page.locator(`a[href="${href}"]`).first()).toBeAttached();
    }
  });

  test('HD7: /dpdp/ copy makes no GDPR/DORA scanning claim', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/dpdp/');
    const text = await page.locator('main, .hero').evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText).join('\n'));
    expect(text).not.toMatch(/DORA/);
    expect(text).not.toMatch(/compliance violations/i);
  });
});
