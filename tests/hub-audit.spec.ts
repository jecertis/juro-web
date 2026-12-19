/**
 * /dpdp/ + /soc2/ tech, SEO and AEO audit fixes (BL-MKT-129).
 * Funnel events, domain-not-found notice, labels, FAQ parity, landmarks.
 */
import { readFileSync } from 'fs';
import { test, expect } from './fixtures';

const IDS = ['https_enforced', 'hsts', 'csp', 'x_content_type_options', 'frame_protection', 'spf', 'dmarc', 'security_txt', 'trust_page_link', 'privacy_policy_link'];

function payload(state: (i: number) => string, detail: (i: number) => string = () => 'x') {
  const signals = IDS.map((id, i) => ({ id, label: id, criteria: ['CC6.7'], state: state(i), detail: detail(i) }));
  const c = (s: string) => signals.filter((x) => x.state === s).length;
  return {
    framework: 'soc2',
    soc2_signals: { framework: 'soc2', signals, counts: { total: 10, observed: c('observed'), not_observed: c('not_observed'), unknown: c('unknown') }, scope_statement: 's', disclaimer: 'd', rule_pack_id: 'p', scanned_at: '2026-12-10T04:39:57.167Z' },
  };
}

async function capture(page: any) {
  const events: any[] = [];
  const errors: any[] = [];
  await page.route('**/api/v1/scan-event', (r: any) => {
    events.push(r.request().postDataJSON());
    return r.fulfill({ status: 200, contentType: 'application/json', body: '{}', headers: { 'access-control-allow-origin': '*' } });
  });
  await page.route('**/api/v1/client-error', (r: any) => {
    errors.push(r.request().postDataJSON());
    return r.fulfill({ status: 200, contentType: 'application/json', body: '{}', headers: { 'access-control-allow-origin': '*' } });
  });
  return { events, errors };
}
const mockScan = (page: any, body: unknown, status = 200) =>
  page.route('**/api/scan', (r: any) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }));
async function scan(page: any, domain = 'example.com') {
  await page.fill('#urlInput', domain);
  await page.check('#consentBox');
  await page.click('#scanBtn');
}

test.describe('/soc2/ funnel events (T1)', () => {
  test('E1: scan_started and scan_success with counts, correct path and shape', async ({ page, siteUrl }) => {
    const { events } = await capture(page);
    await mockScan(page, payload((i) => (i < 6 ? 'observed' : i < 9 ? 'not_observed' : 'unknown')));
    await page.goto(siteUrl + '/soc2/');
    await scan(page);
    await expect(page.locator('#findingsList .finding-card')).toHaveCount(10);
    await expect.poll(() => events.map((e) => e.event)).toEqual(['scan_started', 'scan_success']);
    expect(events.every((e) => e.path === '/soc2/')).toBe(true);
    expect(JSON.parse(events[1].detail)).toEqual({ observed: 6, not_observed: 3, unknown: 1 });
    expect(events[0].detail).toBeUndefined();
  });

  test('E2: validation_failed for invalid_domain and no_consent', async ({ page, siteUrl }) => {
    const { events } = await capture(page);
    await page.goto(siteUrl + '/soc2/');
    await page.fill('#urlInput', 'not a domain');
    await page.check('#consentBox');
    await page.click('#scanBtn');
    await page.click('#noticeOk');
    await page.fill('#urlInput', 'example.com');
    await page.uncheck('#consentBox');
    await page.click('#scanBtn');
    await expect.poll(() => events.length).toBe(2);
    expect(events.map((e) => e.event)).toEqual(['validation_failed', 'validation_failed']);
    expect(JSON.parse(events[0].detail)).toEqual({ reason: 'invalid_domain' });
    expect(JSON.parse(events[1].detail)).toEqual({ reason: 'no_consent' });
  });

  test('E3: api_error carries the HTTP status', async ({ page, siteUrl }) => {
    const { events } = await capture(page);
    await mockScan(page, { error: 'nope' }, 429);
    await page.goto(siteUrl + '/soc2/');
    await scan(page);
    await expect(page.locator('#noticeDialog')).toHaveClass(/is-open/);
    await expect.poll(() => events.map((e) => e.event)).toEqual(['scan_started', 'api_error']);
    expect(JSON.parse(events[1].detail)).toEqual({ status: 429 });
  });

  test('E4: gate_shown fires when the download email modal opens', async ({ page, siteUrl }) => {
    const { events } = await capture(page);
    await mockScan(page, payload(() => 'observed'));
    await page.goto(siteUrl + '/soc2/');
    await scan(page);
    await expect(page.locator('#findingsList .finding-card')).toHaveCount(10);
    await page.click('#downloadBtn');
    await expect(page.locator('#emailModal')).toBeVisible();
    await expect.poll(() => events.map((e) => e.event)).toContain('gate_shown');
  });

  test('E5: a client-side error is beaconed to /api/v1/client-error', async ({ page, siteUrl }) => {
    const { errors } = await capture(page);
    await page.goto(siteUrl + '/soc2/');
    await page.evaluate(() => setTimeout(() => { throw new Error('boom-test'); }, 0));
    await expect.poll(() => errors.length).toBeGreaterThan(0);
    expect(errors[0].message).toContain('boom-test');
    expect(errors[0].path).toBe('/soc2/');
  });

  test('E6: only allowlisted event names are used', async ({ page, siteUrl }) => {
    const src = readFileSync('js/soc2.js', 'utf8');
    const names = [...src.matchAll(/fireScanEvent\('([a-z_]+)'/g)].map((m) => m[1]);
    const allowed = ['validation_failed', 'scan_started', 'scan_success', 'api_error', 'gate_shown'];
    expect(names.length).toBeGreaterThan(0);
    for (const n of names) expect(allowed).toContain(n);
  });
});

test.describe('/soc2/ domain not found (T2)', () => {
  test('N1: unreachable page + unresolved DNS shows the notice, not ten unknown cards', async ({ page, siteUrl }) => {
    const unk = payload(() => 'unknown', (i) => (i === 5 || i === 6 ? 'dns_unresolved' : i === 7 ? 'not_checked' : 'page_blocked_or_unreachable'));
    await mockScan(page, unk);
    await page.goto(siteUrl + '/soc2/');
    await scan(page, 'nosuchdomain-xyz.com');
    await expect(page.locator('#noticeDialog')).toHaveClass(/is-open/);
    await expect(page.locator('#noticeEyebrow')).toHaveText('Domain not found');
    await expect(page.locator('#noticeMessage')).toHaveText('We could not reach nosuchdomain-xyz.com and its DNS did not answer. Check the spelling and try again.');
    await expect(page.locator('#resultsArea')).toBeHidden();
    await expect(page.locator('#findingsList .finding-card')).toHaveCount(0);
  });

  test('N2: partly unknown results keep the normal cards', async ({ page, siteUrl }) => {
    await mockScan(page, payload((i) => (i === 1 ? 'unknown' : 'observed'), (i) => (i === 1 ? 'page_blocked_or_unreachable' : 'x')));
    await page.goto(siteUrl + '/soc2/');
    await scan(page);
    await expect(page.locator('#findingsList .finding-card')).toHaveCount(10);
    await expect(page.locator('#noticeDialog')).not.toHaveClass(/is-open/);
  });
});

for (const path of ['/dpdp/', '/soc2/']) {
  test.describe(`${path} markup`, () => {
    test(`M1: domain input has an accessible name (${path})`, async ({ page, siteUrl }) => {
      await page.goto(siteUrl + path);
      await expect(page.locator('#urlInput')).toHaveAttribute('aria-label', 'Domain to scan');
    });

    test(`M2: scan button says Scan <domain> only for a valid domain (${path})`, async ({ page, siteUrl }) => {
      await page.goto(siteUrl + path);
      await page.fill('#urlInput', 'acme.io');
      await expect(page.locator('#scanBtn')).toHaveText('Scan acme.io');
      await page.fill('#urlInput', 'not a domain');
      await expect(page.locator('#scanBtn')).toHaveText('Scan now');
      await page.fill('#urlInput', 'https://acme.io/');
      await expect(page.locator('#scanBtn')).toHaveText('Scan acme.io');
      await page.fill('#urlInput', '');
      await expect(page.locator('#scanBtn')).toHaveText('Scan now');
    });

    test(`M3: hero is inside the single main landmark and axe region has 0 violations (${path})`, async ({ page, siteUrl }) => {
      await page.goto(siteUrl + path);
      await expect(page.locator('main')).toHaveCount(1);
      await expect(page.locator('main #scan h1')).toHaveCount(1);
      await page.addScriptTag({ content: readFileSync('node_modules/axe-core/axe.min.js', 'utf8') });
      const v = await page.evaluate(async () => (await (window as any).axe.run(document, { runOnly: ['region'] })).violations.map((x: any) => x.id));
      expect(v).toEqual([]);
    });

    test(`M4: title is 60 characters or fewer and og/twitter titles match (${path})`, async ({ page, siteUrl }) => {
      await page.goto(siteUrl + path);
      const title = await page.title();
      expect(title.length).toBeLessThanOrEqual(60);
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', title);
      await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute('content', title);
    });

    test(`M5: no decorative mono eyebrow labels in results or modals (${path})`, async ({ page, siteUrl }) => {
      await page.goto(siteUrl + path);
      await expect(page.locator('.results-eyebrow, .cta-eyebrow, .modal-eyebrow:not(#shareCardHeading), .notice-eyebrow')).toHaveCount(0);
    });
  });
}

test.describe('/soc2/ copy and structured data', () => {
  test('C1: H1, title, hero CPA line and hub section', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/soc2/');
    expect(await page.title()).toBe('SOC 2 Readiness Scanner: Check Your Trust | JuroCompliant');
    await expect(page.locator('h1')).toHaveText('Check the trust your buyers are about to check.');
    const sub = await page.locator('#scan .hero-sub').innerText();
    for (const s of ['no account', 'Under a minute', 'ten', 'Trust Services Criterion', 'not an attestation', 'does not issue SOC 2 reports', 'independent licensed CPA firm']) expect(sub).toContain(s);
    await expect(page.locator('#scan .dated-line')).toHaveCount(0);
    const cards = page.locator('main .hub-section:has(#soc2-resources-heading) a.hub-card');
    await expect(cards).toHaveCount(3);
    expect(await cards.evaluateAll((a) => a.map((x) => x.getAttribute('href')))).toEqual(['/dora-soc2-gap', '/security.html', '/pricing.html']);
  });

  test('C2: JSON-LD has SoftwareApplication, HowTo and dated WebPage; FAQ matches visible FAQ incl. the two new items', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/soc2/');
    const ld = await page.$$eval('script[type="application/ld+json"]', (n) => n.map((s) => JSON.parse(s.textContent || '{}')));
    const g = ld[0]['@graph'];
    const by = (t: string) => g.find((x: any) => x['@type'] === t);
    expect(by('SoftwareApplication').offers).toBeUndefined();
    expect(by('SoftwareApplication').name).toBe('JuroCompliant SOC 2 Readiness Signals Scanner');
    expect(by('HowTo').step).toHaveLength(3);
    expect(by('WebPage').datePublished).toBe('2026-12-10');
    expect(by('WebPage').dateModified).toBe('2026-12-10');
    const faq = by('FAQPage');
    const visible = await page.$$eval('.faq-item', (items) => items.map((i) => [i.querySelector('summary')!.textContent!.trim(), i.querySelector('.faq-answer p')!.textContent!.trim()]));
    expect(faq.mainEntity.map((q: any) => [q.name, q.acceptedAnswer.text])).toEqual(visible);
    const names = visible.map((v: string[]) => v[0]);
    expect(names).toContain('Do I need an account?');
    expect(names).toContain('How long does a scan take?');
  });
});

test.describe('/dpdp/ copy (A1, T6)', () => {
  test('D1: visible hero summary replaces the hidden answer capsule', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/dpdp/');
    await expect(page.locator('.sr-only')).toHaveCount(0);
    await expect(page.locator('#scan .hero-summary')).toBeVisible();
    await expect(page.locator('#scan .hero-summary')).toContainText('Findings to review, not a verdict');
  });

  test('D2: invalid-domain notice has no em-dash', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/dpdp/');
    await page.fill('#urlInput', 'not a domain');
    await page.check('#consentBox');
    await page.click('#scanBtn');
    await expect(page.locator('#noticeMessage')).toHaveText('Enter a domain like example.com, without the protocol.');
  });
});

test.describe('Trust-audit positioning (BL-MKT-131)', () => {
  for (const path of ['/', '/dpdp/', '/soc2/', '/pricing.html']) {
    test(`T1: no "free" claim in visible text, head or JSON-LD (${path})`, async ({ page, siteUrl }) => {
      await page.goto(siteUrl + path);
      const text = await page.evaluate(() => document.body.innerText + '\n' + document.body.textContent);
      const head = await page.evaluate(() => document.title + '\n' + Array.from(document.querySelectorAll('head meta')).map((m) => m.getAttribute('content') || '').join('\n') + '\n' + Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((s) => s.textContent).join('\n'));
      // Narrow allow-list (founder ruling 2026-12-18): only the approved pricing footnote phrase, only on /pricing.html.
      const all = (text + '\n' + head).split(path === '/pricing.html' ? '3 months free on monthly' : '\u0000').join('');
      expect(all.match(/\bfree\b/gi) || []).toHaveLength(0);
    });
  }

  test('T2: /soc2/ never frames audit as our action; titles <= 60', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/soc2/');
    const text = await page.evaluate(() => document.body.textContent || '');
    expect(text).not.toMatch(/audit your|trust audit|audit the trust/i);
    for (const path of ['/', '/dpdp/', '/soc2/']) {
      await page.goto(siteUrl + path);
      expect((await page.title()).length).toBeLessThanOrEqual(60);
    }
  });

  test('T3: homepage and /dpdp/ headlines', async ({ page, siteUrl }) => {
    await page.goto(siteUrl + '/');
    await expect(page.locator('h1')).toHaveText('Audit your trust before your buyers do.');
    await expect(page.locator('.hero-tagline')).toHaveText('Compliance you can prove.');
    await page.goto(siteUrl + '/dpdp/');
    await expect(page.locator('h1')).toHaveText('Audit the trust your users give you.');
    await expect(page.locator('#ctaBlock .cta-headline')).toHaveText("Here's what your buyers see. Now make it provable.");
  });
});
