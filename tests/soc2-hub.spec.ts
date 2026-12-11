/**
 * /soc2/ hub (BL-MKT-126). The scan API is mocked with page.route; the page
 * must render counts and per-signal states only, never a score or verdict.
 */
import { test, expect } from './fixtures';

const IDS: Array<[string, string, string[]]> = [
  ['https_enforced', 'Homepage served over HTTPS', ['CC6.7']],
  ['hsts', 'HSTS header present', ['CC6.7']],
  ['csp', 'Content-Security-Policy header enforced', ['CC6.8']],
  ['x_content_type_options', 'X-Content-Type-Options: nosniff', ['CC6.8']],
  ['frame_protection', 'Frame protection (X-Frame-Options or CSP frame-ancestors)', ['CC6.6']],
  ['spf', 'SPF record published', ['CC6.6']],
  ['dmarc', 'DMARC record published', ['CC6.6']],
  ['security_txt', 'security.txt with a Contact field (RFC 9116)', ['CC2.3', 'CC7.3']],
  ['trust_page_link', 'Security or trust page linked from homepage', ['CC2.3']],
  ['privacy_policy_link', 'Privacy policy linked from homepage', ['CC2.3', 'P1.1']],
];

function body(states: string[]) {
  const signals = IDS.map(([id, label, criteria], i) => ({ id, label, criteria, state: states[i], detail: 'x' }));
  const count = (s: string) => states.filter((x) => x === s).length;
  return {
    framework: 'soc2',
    soc2_signals: {
      framework: 'soc2',
      signals,
      counts: { total: 10, observed: count('observed'), not_observed: count('not_observed'), unknown: count('unknown') },
      scope_statement: 'SCOPE-TEXT ten externally observable signals read passively.',
      disclaimer: 'DISCLAIMER-TEXT not an attestation, assessment or compliance conclusion.',
      rule_pack_id: 'juro-soc2-web-signals@1.0.0',
      scanned_at: '2026-12-10T04:39:57.167Z',
    },
  };
}

const MIXED = ['observed', 'observed', 'not_observed', 'not_observed', 'not_observed', 'observed', 'observed', 'not_observed', 'not_observed', 'observed'];

async function scan(page: any, domain = 'example.com') {
  await page.fill('#urlInput', domain);
  await page.check('#consentBox');
  await page.click('#scanBtn');
}

test.describe('/soc2/ hub', () => {
  test('S1: renders 10 rows and the counts summary', async ({ page, siteUrl }) => {
    await page.route('**/api/scan', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body(MIXED)) }));
    await page.goto(siteUrl + '/soc2/');
    await scan(page);
    await expect(page.locator('#soc2Results .soc2-row')).toHaveCount(10);
    await expect(page.locator('#soc2Counts')).toHaveText('5 observed / 5 not observed / 0 could not check');
    await expect(page.locator('[data-signal="security_txt"] .soc2-chip')).toHaveText(['CC2.3', 'CC7.3']);
    await expect(page.locator('[data-signal="hsts"] .soc2-pill')).toHaveText('Observed');
    await expect(page.locator('[data-signal="csp"] .soc2-pill')).toHaveText('Not observed');
    await expect(page.locator('#soc2Results')).toContainText('SCOPE-TEXT');
    await expect(page.locator('#soc2Results')).toContainText('DISCLAIMER-TEXT');
    await expect(page.locator('#soc2Results a[href^="mailto:help@jurocompliant.com?subject=SOC%202%20readiness"]')).toHaveAttribute('href', /^mailto:help@jurocompliant\.com\?subject=SOC%202%20readiness[^&]*example\.com/);
  });

  test('S2: unknown state shows Could not check', async ({ page, siteUrl }) => {
    const states = [...MIXED];
    states[1] = 'unknown';
    await page.route('**/api/scan', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body(states)) }));
    await page.goto(siteUrl + '/soc2/');
    await scan(page);
    await expect(page.locator('[data-signal="hsts"] .soc2-pill')).toHaveText('Could not check');
    await expect(page.locator('#soc2Counts')).toContainText('1 could not check');
  });

  test('S3: null soc2_signals shows a re-run message', async ({ page, siteUrl }) => {
    await page.route('**/api/scan', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ framework: 'soc2', soc2_signals: null, cached: true }) }));
    await page.goto(siteUrl + '/soc2/');
    await scan(page);
    await expect(page.locator('#soc2Results .soc2-msg')).toContainText('re-run the scan later');
    await expect(page.locator('#soc2Results .soc2-row')).toHaveCount(0);
  });

  test('S4: error response shows a notice with the API error text', async ({ page, siteUrl }) => {
    await page.route('**/api/scan', (r) => r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: 'Rate limit hit <b>x</b>' }) }));
    await page.goto(siteUrl + '/soc2/');
    await scan(page);
    await expect(page.locator('#soc2Results .soc2-msg')).toHaveText('Rate limit hit <b>x</b>');
    await expect(page.locator('#soc2Results b')).toHaveCount(0);
  });

  test('S5: request body carries framework soc2 and the bare domain', async ({ page, siteUrl }) => {
    let posted: any = null;
    await page.route('**/api/scan', (r) => {
      posted = r.request().postDataJSON();
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body(MIXED)) });
    });
    await page.goto(siteUrl + '/soc2/');
    await scan(page, 'https://Example.com/');
    await expect(page.locator('#soc2Results .soc2-row')).toHaveCount(10);
    expect(posted).toEqual({ url: 'example.com', framework: 'soc2' });
  });

  test('S6: validation blocks bad domains and missing consent without a request', async ({ page, siteUrl }) => {
    let calls = 0;
    await page.route('**/api/scan', (r) => { calls++; return r.fulfill({ status: 200, body: '{}' }); });
    await page.goto(siteUrl + '/soc2/');
    await page.fill('#urlInput', 'not a domain');
    await page.check('#consentBox');
    await page.click('#scanBtn');
    await expect(page.locator('#soc2Status')).toContainText('without the protocol');
    await page.fill('#urlInput', 'example.com');
    await page.uncheck('#consentBox');
    await page.click('#scanBtn');
    await expect(page.locator('#soc2Status')).toContainText('authorised');
    expect(calls).toBe(0);
  });

  test('S6b: validation message is visible in the viewport at 1280x648', async ({ page, siteUrl }) => {
    await page.setViewportSize({ width: 1280, height: 648 });
    await page.goto(siteUrl + '/soc2/');
    await page.fill('#urlInput', 'not a domain');
    await page.check('#consentBox');
    await page.click('#scanBtn');
    const status = page.locator('#soc2Status');
    await expect(status).toContainText('without the protocol');
    await expect(status).toHaveAttribute('role', 'status');
    await expect(status).toHaveAttribute('aria-live', 'polite');
    await expect(status).toBeInViewport({ ratio: 1 });
  });

  test('S7: results area has no pass/fail/score/grade/compliant wording', async ({ page, siteUrl }) => {
    await page.route('**/api/scan', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body(MIXED)) }));
    await page.goto(siteUrl + '/soc2/');
    await scan(page);
    await expect(page.locator('#soc2Results .soc2-row')).toHaveCount(10);
    const text = await page.locator('#soc2Results').innerText();
    expect(text).not.toMatch(/\b(pass|fail|score|grade|compliant)\b/i);
    expect(text).not.toMatch(/\d\s?%/);
  });

  test('S8: only the pageview beacon fires on load; no leads call', async ({ page, siteUrl }) => {
    const calls: string[] = [];
    page.on('request', (rq) => { if (/\/api\//.test(rq.url())) calls.push(new URL(rq.url()).pathname); });
    await page.route('**/api/**', (r) => r.fulfill({ status: 200, body: '{}', contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } }));
    await page.goto(siteUrl + '/soc2/');
    await page.waitForTimeout(500);
    expect(calls).toEqual(['/api/v1/pageview']);
  });

  test('S9: static copy states the CPA-firm disclaimer, no pricing, FAQ JSON-LD matches visible FAQ', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/soc2/');
    await expect(page.locator('body')).toContainText('JuroCompliant does not issue SOC 2 reports');
    await expect(page.locator('body')).toContainText('independent licensed CPA firm');
    await expect(page.locator('main')).not.toContainText(/[₹€$]\s?\d/);
    const ld = await page.$$eval('script[type="application/ld+json"]', (n) => n.map((s) => JSON.parse(s.textContent || '{}')));
    const faq = ld[0]['@graph'].find((g: any) => g['@type'] === 'FAQPage');
    const visible = await page.$$eval('.faq-item', (items) => items.map((i) => [i.querySelector('summary')!.textContent!.trim(), i.querySelector('.faq-answer p')!.textContent!.trim()]));
    expect(faq.mainEntity.map((q: any) => [q.name, q.acceptedAnswer.text])).toEqual(visible);
  });
});
