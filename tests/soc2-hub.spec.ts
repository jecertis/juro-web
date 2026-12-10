/**
 * /soc2/ hub (BL-MKT-126, BL-MKT-129). The page mirrors the /dpdp/ scanner layout and
 * flow. The scan API is mocked with page.route; the page must render counts and
 * per-signal states only, never a score or verdict.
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

const mockScan = (page: any, payload: unknown, status = 200) =>
  page.route('**/api/scan', (r: any) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(payload) }));

test.describe('/soc2/ hub', () => {
  test('S1: renders 10 signal cards, metric counts, criteria rows and scope text', async ({ page, siteUrl }) => {
    await mockScan(page, body(MIXED));
    await page.goto(siteUrl + '/soc2/');
    await scan(page);
    await expect(page.locator('#resultsArea')).toBeVisible();
    await expect(page.locator('#findingsList .finding-card')).toHaveCount(10);
    await expect(page.locator('#oCount')).toHaveText('5');
    await expect(page.locator('#nCount')).toHaveText('5');
    await expect(page.locator('#uCount')).toHaveText('0');
    await expect(page.locator('#tCount')).toHaveText('10');
    await expect(page.locator('#scanTargetLabel')).toHaveText('example.com');
    await expect(page.locator('.results-headline')).toHaveText('Your SOC 2 signals');
    await expect(page.locator('[data-fid="security_txt"] .finding-id')).toHaveText('CC2.3 · CC7.3');
    await expect(page.locator('[data-fid="hsts"] .sev-pill')).toHaveText('Observed');
    await expect(page.locator('[data-fid="csp"] .sev-pill')).toHaveText('Not observed');
    await expect(page.locator('[data-fid="csp"] .rem-label')).toHaveText('How to address it');
    await expect(page.locator('[data-fid="csp"] .impact-label')).toHaveText('What this means');
    // CC6.6 covers frame_protection (not observed), spf and dmarc (observed): 2 of 3 observed.
    await expect(page.locator('#criteriaRows .posture-row', { hasText: 'CC6.6' })).toContainText('2 of 3 observed');
    await expect(page.locator('#criteriaRows .posture-row')).toHaveCount(6);
    await expect(page.locator('#soc2Scope')).toContainText('SCOPE-TEXT');
    await expect(page.locator('#soc2Scope')).toContainText('DISCLAIMER-TEXT');
    await expect(page.locator('#soc2Scope')).toContainText('juro-soc2-web-signals@1.0.0');
    await expect(page.locator('#emptyState')).toBeHidden();
    await expect(page.locator('#ctaBtn')).toHaveAttribute('href', /^mailto:help@jurocompliant\.com\?subject=SOC%202%20readiness[^&]*example\.com/);
    await expect(page.locator('#ctaBlock')).toBeVisible();
  });

  test('S2: unknown state shows Could not check with the re-run note', async ({ page, siteUrl }) => {
    const states = [...MIXED];
    states[1] = 'unknown';
    await mockScan(page, body(states));
    await page.goto(siteUrl + '/soc2/');
    await scan(page);
    await expect(page.locator('[data-fid="hsts"] .sev-pill')).toHaveText('Could not check');
    await expect(page.locator('[data-fid="hsts"] .finding-desc')).toContainText('could not be checked');
    await expect(page.locator('#uCount')).toHaveText('1');
  });

  test('S3: metric cards filter the list by state (click and keyboard)', async ({ page, siteUrl }) => {
    await mockScan(page, body(MIXED));
    await page.goto(siteUrl + '/soc2/');
    await scan(page);
    await expect(page.locator('#findingsList .finding-card')).toHaveCount(10);
    const notObs = page.locator('#stateFilters [data-filter="not_observed"]');
    await notObs.click();
    await expect(notObs).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#stateFilters [data-filter="all"]')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#findingsList .finding-card.not_observed').first()).toBeVisible();
    await expect(page.locator('#findingsList .finding-card.observed').first()).toBeHidden();
    expect(await page.locator('#findingsList .finding-card').evaluateAll((n) => n.filter((c) => (c as HTMLElement).style.display !== 'none').length)).toBe(5);
    // The zero-count tile ("Could not check") is disabled and does not filter.
    await page.locator('#stateFilters [data-filter="unknown"]').click();
    await expect(notObs).toHaveAttribute('aria-pressed', 'true');
    // Keyboard: focus a tile and press Enter.
    await page.locator('#stateFilters [data-filter="all"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#stateFilters [data-filter="all"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#findingsList .finding-card.observed').first()).toBeVisible();
  });

  test('S4: null soc2_signals shows the re-run message in the notice dialog', async ({ page, siteUrl }) => {
    await mockScan(page, { framework: 'soc2', soc2_signals: null, cached: true });
    await page.goto(siteUrl + '/soc2/');
    await scan(page);
    await expect(page.locator('#noticeDialog')).toHaveClass(/is-open/);
    await expect(page.locator('#noticeMessage')).toContainText('re-run the scan later');
    await expect(page.locator('#resultsArea')).toBeHidden();
    await expect(page.locator('#findingsList .finding-card')).toHaveCount(0);
    await expect(page.locator('#emptyState')).toBeVisible();
  });

  test('S5: 429 shows the API error text as plain text in the notice dialog', async ({ page, siteUrl }) => {
    await mockScan(page, { error: 'Rate limit hit <b>x</b>' }, 429);
    await page.goto(siteUrl + '/soc2/');
    await scan(page);
    await expect(page.locator('#noticeEyebrow')).toHaveText('Rate limited');
    await expect(page.locator('#noticeMessage')).toHaveText('Rate limit hit <b>x</b>');
    await expect(page.locator('#noticeMessage b')).toHaveCount(0);
    await expect(page.locator('#noticeCard')).toHaveClass(/is-error/);
  });

  test('S6: request body carries framework soc2 and the bare domain', async ({ page, siteUrl }) => {
    let posted: any = null;
    await page.route('**/api/scan', (r) => {
      posted = r.request().postDataJSON();
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body(MIXED)) });
    });
    await page.goto(siteUrl + '/soc2/');
    await scan(page, 'https://Example.com/');
    await expect(page.locator('#findingsList .finding-card')).toHaveCount(10);
    expect(posted).toEqual({ url: 'example.com', framework: 'soc2' });
  });

  test('S7: bad domain and missing consent show a notice and send no request; button label follows input', async ({ page, siteUrl }) => {
    let calls = 0;
    await page.route('**/api/scan', (r) => { calls++; return r.fulfill({ status: 200, body: '{}' }); });
    await page.goto(siteUrl + '/soc2/');
    await page.fill('#urlInput', 'acme.io');
    await expect(page.locator('#scanBtn')).toHaveText('Scan acme.io');
    await page.fill('#urlInput', 'not a domain');
    await page.check('#consentBox');
    await page.click('#scanBtn');
    await expect(page.locator('#noticeDialog')).toHaveClass(/is-open/);
    await expect(page.locator('#noticeMessage')).toContainText('without the protocol');
    await page.click('#noticeOk');
    await expect(page.locator('#noticeDialog')).not.toHaveClass(/is-open/);
    await page.fill('#urlInput', 'example.com');
    await page.uncheck('#consentBox');
    await page.click('#scanBtn');
    await expect(page.locator('#noticeEyebrow')).toHaveText('Confirm authorisation');
    await expect(page.locator('#noticeMessage')).toContainText('authorised');
    expect(calls).toBe(0);
  });

  test('S8: results area has no pass/fail/score/grade/compliant/ready wording or percentages', async ({ page, siteUrl }) => {
    await mockScan(page, body(MIXED));
    await page.goto(siteUrl + '/soc2/');
    await scan(page);
    await expect(page.locator('#findingsList .finding-card')).toHaveCount(10);
    const text = await page.locator('#resultsArea').innerText();
    expect(text).not.toMatch(/\b(pass|fail|score|grade|compliant|ready|clear)\b/i);
    expect(text).not.toMatch(/\d\s?%/);
  });

  test('S9: only the pageview beacon fires on load; no leads call', async ({ page, siteUrl }) => {
    const calls: string[] = [];
    page.on('request', (rq) => { if (/\/api\//.test(rq.url())) calls.push(new URL(rq.url()).pathname); });
    await page.route('**/api/**', (r) => r.fulfill({ status: 200, body: '{}', contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } }));
    await page.goto(siteUrl + '/soc2/');
    await page.waitForTimeout(500);
    expect(calls).toEqual(['/api/v1/pageview']);
  });

  test('S10: static copy states the CPA-firm disclaimer, no pricing, FAQ JSON-LD matches visible FAQ', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/soc2/');
    await expect(page.locator('body')).toContainText('JuroCompliant does not issue SOC 2 reports');
    await expect(page.locator('body')).toContainText('independent licensed CPA firm');
    await expect(page.locator('main')).not.toContainText(/[₹€$]\s?\d/);
    const ld = await page.$$eval('script[type="application/ld+json"]', (n) => n.map((s) => JSON.parse(s.textContent || '{}')));
    const faq = ld[0]['@graph'].find((g: any) => g['@type'] === 'FAQPage');
    const visible = await page.$$eval('.faq-item', (items) => items.map((i) => [i.querySelector('summary')!.textContent!.trim(), i.querySelector('.faq-answer p')!.textContent!.trim()]));
    expect(faq.mainEntity.map((q: any) => [q.name, q.acceptedAnswer.text])).toEqual(visible);
  });

  test('S11: API strings are inserted as text, never as HTML (malicious label)', async ({ page, siteUrl }) => {
    const evil = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=1</script>';
    const payload = body(MIXED);
    payload.soc2_signals.signals[0].label = evil;
    payload.soc2_signals.signals[0].criteria = ['<b>CC6.7</b>'];
    payload.soc2_signals.scope_statement = '<i>scope</i>';
    await mockScan(page, payload);
    await page.goto(siteUrl + '/soc2/');
    await scan(page);
    await expect(page.locator('#findingsList .finding-card')).toHaveCount(10);
    await expect(page.locator('[data-fid="https_enforced"] .finding-title')).toHaveText(evil);
    await expect(page.locator('[data-fid="https_enforced"] .finding-id')).toHaveText('<b>CC6.7</b>');
    await expect(page.locator('#findingsList img, #findingsList b, #soc2Scope i')).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).__pwned)).toBeUndefined();
  });

  test('S12: Download Report is ungated (no email modal, no leads call) and saves an HTML report', async ({ page, siteUrl }) => {
    const leads: string[] = [];
    page.on('request', (rq) => { if (/\/api\/v1\/leads/.test(rq.url())) leads.push(rq.url()); });
    await mockScan(page, body(MIXED));
    await page.goto(siteUrl + '/soc2/');
    await scan(page);
    await expect(page.locator('#findingsList .finding-card')).toHaveCount(10);
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#downloadBtn')]);
    expect(download.suggestedFilename()).toMatch(/^juro-soc2-signals-example\.com-\d{4}-\d{2}-\d{2}\.html$/);
    await expect(page.locator('#emailModal')).toHaveCount(0);
    await expect(page.locator('#prDomain')).toHaveText('example.com');
    await expect(page.locator('#prFindingsList .pr-finding')).toHaveCount(10);
    await expect(page.locator('.prh-scope')).toHaveText('SOC 2 readiness signals · Public footprint');
    expect(leads).toEqual([]);
  });
});
