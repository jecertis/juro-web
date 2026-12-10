/**
 * Homepage two-door entry and /dpdp/ hub (BL-MKT-125).
 * Homepage: DPDP door is live, SOC 2 door is "coming soon" with no dead link
 * and no price. /dpdp/ carries the scanner and its own canonical.
 */
import { test, expect } from './fixtures';

test.describe('home — two-door entry', () => {
  test('HD1: homepage links to /dpdp/ and keeps a Scan your website CTA', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/');
    await expect(page.getByRole('link', { name: /Scan your website/ })).toHaveAttribute('href', '/dpdp/');
    await expect(page.locator('#door-dpdp .door-status')).toHaveText('Live');
  });

  test('HD2: SOC 2 door is coming soon, has no /soc2/ link and shows no price', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/');
    const soc2 = page.locator('#door-soc2');
    await expect(soc2.locator('.door-status')).toHaveText('Coming soon');
    await expect(soc2.locator('a[href^="/soc2"]')).toHaveCount(0);
    await expect(page.locator('a[href^="/soc2"]')).toHaveCount(0);
    await expect(soc2).not.toContainText(/[₹€$]\s?\d/);
    await expect(soc2).toContainText('does not issue SOC 2 reports');
  });

  test('HD8: utm params on / are carried onto the /dpdp/ links', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/?utm_source=linkedin&utm_medium=social&utm_campaign=x');
    await expect(page.getByRole('link', { name: /Scan your website/ })).toHaveAttribute('href', /^\/dpdp\/\?utm_source=linkedin/);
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
