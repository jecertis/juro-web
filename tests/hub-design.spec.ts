/**
 * Hub design pass (BL-MKT-129): shared nav, no horizontal overflow at 375px,
 * and the moved pricing page.
 */
import { test, expect } from './fixtures';

const PAGES = ['/', '/dpdp/', '/soc2/', '/security.html', '/pricing.html'];
const NAV: Array<[string, string]> = [
  ['/dpdp/', 'DPDP'],
  ['/soc2/', 'SOC 2'],
  ['/blog/', 'Blog'],
  ['/install.html', 'Install'],
  ['/security.html', 'Security'],
];

test.describe('hub design pass', () => {
  for (const path of PAGES) {
    test(`HX1: no horizontal overflow at 375px on ${path}`, async ({ page, siteUrl }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(siteUrl + path);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over).toBeLessThanOrEqual(0);
      const wide = await page.evaluate(() => {
        const w = document.documentElement.clientWidth;
        return Array.from(document.querySelectorAll('body *')).filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width > 0 && r.right > w + 1 && getComputedStyle(e).position !== 'fixed' && !(e as HTMLElement).closest('.mobile-nav-drawer, [aria-hidden="true"], #printReport');
        }).map((e) => e.tagName + '.' + (e as HTMLElement).className).slice(0, 5);
      });
      expect(wide).toEqual([]);
    });

    test(`HX2: shared nav on ${path} has the 5 links`, async ({ page, siteUrl }) => {
      await page.goto(siteUrl + path);
      const links = page.locator('header nav[aria-label="Primary"] a');
      await expect(links).toHaveCount(5);
      for (let i = 0; i < NAV.length; i++) {
        await expect(links.nth(i)).toHaveAttribute('href', NAV[i][0]);
        await expect(links.nth(i)).toHaveText(NAV[i][1]);
      }
      const logo = page.locator('header a.logo');
      await expect(logo).toHaveAttribute('href', '/');
      const current = page.locator('header nav[aria-label="Primary"] a[aria-current="page"]');
      if (path === '/' || path === '/pricing.html') await expect(current).toHaveCount(0);
      else {
        await expect(current).toHaveCount(1);
        await expect(current).toHaveAttribute('href', path);
      }
    });
  }

  test('HX3: /pricing.html carries the moved pricing text and amounts', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/pricing.html');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://jurocompliant.com/pricing.html');
    await expect(page.locator('h1')).toHaveText('Pay for evidence, not for a dashboard seat');
    const t = await page.locator('main').innerText();
    for (const s of ['$99', '$149', '$9', '$15', '$29', '₹8,999', '₹799', '₹2,499', 'Billed ₹8,999 + 18% GST', 'Billed ₹799 + 18% GST', 'Billed ₹2,499 + 18% GST', 'Prices are shown in USD and billed in INR at the amounts shown, GST extra.', 'GST', 'By quote', 'Talk to us', '30 days']) {
      expect(t).toContain(s);
    }
    for (const s of ['₹9,999', '₹14,990', '₹1,499', '₹2,999', '40' + ',000', '1,50' + ',000', '5,00' + ',000', 'DPDP + SOC' + ' 2']) expect(t).not.toContain(s);
  });

  test('HX3b: /pricing.html unlock section matches the approved design: Project card first, then Yearly, Monthly, One-time', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/pricing.html');
    const sec = page.locator('#pricing');
    await expect(sec).toContainText('UNLOCK YOUR REPORT');
    await expect(sec.getByRole('heading', { level: 2 })).toHaveText('What to fix, plus a signed report you can send to buyers');
    const cards = sec.locator('.pv3-card');
    await expect(cards).toHaveCount(4);
    await expect(cards.nth(0)).toContainText('Project, done with you');
    await expect(cards.nth(0)).toContainText('By quote');
    await expect(cards.nth(0)).toContainText('MOST COMPLETE');
    await expect(cards.nth(1)).toContainText('BEST VALUE');
    await expect(cards.nth(1).locator('.pv3-radio')).toBeChecked();
    await expect(cards.nth(1).locator('s')).toHaveText('$149');
    await expect(cards.nth(1).locator('.pv3-num')).toHaveText('$99');
    await expect(cards.nth(1).locator('.pv3-bill')).toHaveText('Billed \u20B98,999 + 18% GST');
    await expect(cards.nth(2).locator('s')).toHaveText('$15');
    await expect(cards.nth(2).locator('.pv3-num')).toHaveText('$9');
    await expect(cards.nth(2).locator('.pv3-bill')).toHaveText('Billed \u20B9799 + 18% GST');
    await expect(cards.nth(3).locator('s')).toHaveCount(0);
    await expect(cards.nth(3).locator('.pv3-num')).toHaveText('$29');
    await expect(cards.nth(3).locator('.pv3-bill')).toHaveText('Billed \u20B92,499 + 18% GST');
    await expect(cards.nth(3)).toContainText('Your scan results, one time. One re-check of DPDP or SOC 2. No monitoring.');
    await expect(sec).toContainText('One plan covers your DPDP and SOC 2 reports. Prices per domain, + GST.');
    await expect(cards.nth(0)).toContainText('Priced after a short call.');
    // priced cards: five rows, yearly and monthly tick all five, one-time ticks the first two; project: Everything in Yearly + two ticks, no crosses
    const rows = ['What to fix, finding by finding + signed PDF report', 'One re-check after 30 days', 'Monthly re-scan and score history', 'Change alerts when something breaks', 'A current signed report to share with buyers'];
    const ticks = [[1, 1, 1, 1, 1], [1, 1, 1, 1, 1], [1, 1, 0, 0, 0]];
    for (let c = 0; c < 3; c++) {
      const li = cards.nth(c + 1).locator('.pv3-feat li');
      await expect(li).toHaveCount(5);
      for (let i = 0; i < 5; i++) {
        await expect(li.nth(i)).toContainText(rows[i]);
        await expect(li.nth(i).locator('svg')).toHaveAttribute('aria-label', ticks[c][i] ? 'Included' : 'Not included');
      }
    }
    await expect(cards.nth(0).locator('.pv3-feat li')).toHaveText(['Everything in Yearly', 'Our team does the readiness work with you', 'SOC 2 report from an independent CPA firm']);
    await expect(cards.nth(0).locator('.pv3-feat svg[aria-label="Not included"]')).toHaveCount(0);
    // no framework choice, and the section is narrow and short (founder feedback 2026-12-18)
    await expect(sec.locator('input[type=radio]')).toHaveCount(3);
    await expect(sec.getByRole('button', { name: /^(DPDP|SOC 2)$/ })).toHaveCount(0);
    await page.setViewportSize({ width: 1280, height: 900 });
    const box = (await sec.boundingBox())!;
    expect(box.width).toBeLessThanOrEqual(1040);
    expect(box.height).toBeLessThan(620);
    await cards.nth(2).locator('.pv3-hd').click();
    await expect(cards.nth(2).locator('.pv3-radio')).toBeChecked();
    await expect(cards.nth(1).locator('.pv3-radio')).not.toBeChecked();
    await expect(sec).toContainText('3 months free on monthly, or \u20B92,499 + GST off your first year.');
    await expect(cards.locator('a.pv3-cta[href="/#scan"]')).toHaveText(['Start with a scan', 'Start with a scan', 'Start with a scan']);
    await expect(page.locator('main')).not.toContainText('@');
  });

  test('HX4: /dpdp/ links to pricing once in the body and no longer carries the removed sections', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/dpdp/');
    await expect(page.locator('main a[href="/pricing.html"]')).toHaveCount(1);
    for (const sel of ['#dpdpCountdown', '.stakes-strip', '.trust-strip', '#sizzleVideo', '.diff-table', '#pricing']) {
      await expect(page.locator(sel)).toHaveCount(0);
    }
  });

  test('HX5: removed decoration is gone from the four pages', async ({ page, siteUrl }) => {
    for (const path of ['/', '/dpdp/', '/soc2/', '/security.html']) {
      await page.goto(siteUrl + path);
      await expect(page.locator('.hero-eyebrow')).toHaveCount(0);
      await expect(page.locator('h1 strong')).toHaveCount(0);
    }
  });
});
