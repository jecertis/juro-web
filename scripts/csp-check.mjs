// Load pages against scripts/serve-with-headers.py and report CSP violations.
// Usage: node scripts/csp-check.mjs [baseUrl] [--shots dir]
// baseUrl must NOT be localhost/127.0.0.1: config.js leaves the API unset there,
// which would hide the production connect-src path. Use a mapped host name:
//   chromium --host-resolver-rules="MAP jurocompliant.test 127.0.0.1" (done below).
// api.jurocompliant.com is stubbed so no test traffic reaches production.
import { chromium } from '@playwright/test';
import fs from 'fs';

const base = process.argv[2] || 'http://jurocompliant.test:8080';
const shotIdx = process.argv.indexOf('--shots');
const shots = shotIdx > 0 ? process.argv[shotIdx + 1] : null;
if (shots) fs.mkdirSync(shots, { recursive: true });
const pages = ['/', '/dpdp/', '/soc2/', '/pricing.html', '/privacy.html', '/security.html', '/checklist.html',
  '/dpdp-data-flow-mapper.html', '/install.html', '/about.html', '/partners.html', '/directory.html',
  '/blog/', '/blog/dpdp-rules-2025-explained.html', '/blog/dpdp-ipo-risk-disclosure.html',
  '/blog/compliance-scan-insurance-premium.html', '/dora-soc2-gap.html', '/strawman-scan.html', '/which-juro.html'];

const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP jurocompliant.test 127.0.0.1'] });
let total = 0;
for (const vp of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  const ctx = await browser.newContext({ viewport: vp });
  await ctx.route('https://api.jurocompliant.com/**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true,"findings":[]}' }));
  for (const p of pages) {
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      window.__csp = [];
      document.addEventListener('securitypolicyviolation', (e) =>
        window.__csp.push(`${e.violatedDirective} blocked ${e.blockedURI} @${(e.sourceFile || '').slice(-40)}:${e.lineNumber}`));
    });
    const errs = [];
    page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
    const resp = await page.goto(base + p, { waitUntil: 'load' });
    await page.waitForTimeout(600);
    const v = await page.evaluate(() => window.__csp);
    const banner = await page.locator('#cookieBanner').isVisible();
    const hdr = resp.headers();
    const ok = !!hdr['content-security-policy'] && hdr['referrer-policy'] === 'strict-origin-when-cross-origin';
    console.log(`${vp.width} ${p} status=${resp.status()} headers=${ok} banner=${banner} violations=${v.length}${errs.length ? ' ' + errs.join('|') : ''}`);
    v.forEach((x) => console.log('   VIOLATION', x));
    total += v.length;
    if (shots && vp.width === 1280 && ['/', '/privacy.html', '/dpdp/'].includes(p)) await page.screenshot({ path: `${shots}/${p.replace(/\W/g, '_')}-1280.png` });
    if (shots && vp.width === 390 && ['/', '/checklist.html'].includes(p)) await page.screenshot({ path: `${shots}/${p.replace(/\W/g, '_')}-390.png` });
    await page.close();
  }
  await ctx.close();
}
await browser.close();
console.log('TOTAL VIOLATIONS', total);
process.exit(total ? 1 : 0);
