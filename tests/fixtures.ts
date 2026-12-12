import { test as base, expect } from '@playwright/test';
import * as http from 'http';
import * as path from 'path';
import * as fs from 'fs';
import type { AddressInfo } from 'net';

const REPO_ROOT = path.resolve(__dirname, '..');

// BL-MKT-134: JURO_TEST_CSP=1 serves the production Content-Security-Policy and
// Referrer-Policy (scripts/csp-policy.txt) and fails any test whose page logs a
// CSP violation. Off by default so the regular suite is unchanged.
const CSP_ON = process.env.JURO_TEST_CSP === '1';
const CSP_POLICY = CSP_ON
  ? fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'csp-policy.txt'), 'utf8').trim()
  : '';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
};

function startStaticServer(): Promise<http.Server> {
  const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    // Directory URLs ("/", "/dpdp/") resolve to their index.html, as on GitHub Pages.
    const rel = urlPath.endsWith('/') ? urlPath.replace(/^\//, '') + 'index.html' : urlPath.replace(/^\//, '');
    const full = path.join(REPO_ROOT, rel);
    if (!full.startsWith(REPO_ROOT) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
      res.statusCode = 404;
      res.end('not found');
      return;
    }
    const ext = path.extname(full);
    const headers: Record<string, string> = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
    if (CSP_ON) {
      headers['Content-Security-Policy'] = CSP_POLICY;
      headers['Referrer-Policy'] = 'strict-origin-when-cross-origin';
    }
    res.writeHead(200, headers);
    fs.createReadStream(full).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

export interface PostureScoreEntry {
  regulation: 'DPDP' | 'GDPR' | 'DORA' | 'EU AI Act';
  brand: string;
  surface: 'website' | 'infrastructure';
  rule_pack_id: string;
  rule_pack_sha: string;
  score: number;
  rules_total: number;
  rules_passed: number;
  weighted_total: number;
  weighted_passed: number;
  scope_statement: string;
  scanned_at: string;
}

export interface ScanResponse {
  url?: string;
  elapsed?: string | number;
  posture?: Array<{ rule: string; status: 'clear' | 'fail'; description?: string }>;
  posture_score?: PostureScoreEntry | null;
  posture_scores?: PostureScoreEntry[];
  findings?: Array<{
    id: string;
    sev: 'critical' | 'high' | 'medium';
    title: string;
    desc: string;
    rule: string;
    location: string;
    remediation: string;
  }>;
  cached?: boolean;
  scanned_at?: string;
  error?: string;
}

export interface LeadRequest {
  url: string;
  body: any;
}

export interface PageviewRequest {
  url: string;
  body: any;
}

export interface MockApi {
  respondWith(body: ScanResponse, status?: number): void;
  respondError(status: number, body?: string): void;
  fail(): void;
  requests(): Array<{ url: string; body: any }>;
  /**
   * Captured POSTs to /api/v1/leads, in order. The mock always 200s with
   * `{ok:true}` so the UI's success path runs; tests assert the payload
   * shape here to guard the client-side submitLead() contract.
   */
  leadsRequests(): LeadRequest[];
  /**
   * Captured POSTs to /api/v1/pageview (fire-and-forget beacon). Body may
   * be null when the beacon went out via navigator.sendBeacon with a Blob
   * payload — tests should fall back to asserting the URL was hit.
   */
  pageviewRequests(): PageviewRequest[];
  /** Captured POSTs to /api/v1/scan-event (analytics lifecycle beacon). */
  scanEventRequests(): Array<{ url: string; body: any }>;
  /** Captured POSTs to /api/v1/client-error (JS error beacon). */
  clientErrorRequests(): Array<{ url: string; body: any }>;
}

type Fixtures = {
  siteUrl: string;
  mockApi: MockApi;
  cspGuard: void;
};

type WorkerFixtures = {
  staticServer: http.Server;
};

export const test = base.extend<Fixtures, WorkerFixtures>({
  staticServer: [
    async ({}, use) => {
      const s = await startStaticServer();
      await use(s);
      await new Promise<void>((r) => s.close(() => r()));
    },
    { scope: 'worker', auto: true },
  ],

  cspGuard: [
    async ({ page }, use) => {
      const violations: string[] = [];
      if (CSP_ON) {
        page.on('console', (m) => {
          const t = m.text();
          if (/Content Security Policy|Refused to/i.test(t)) violations.push(t);
        });
      }
      await use();
      if (CSP_ON) expect(violations, 'CSP violations').toEqual([]);
    },
    { auto: true },
  ],

  siteUrl: async ({ staticServer }, use) => {
    const { port } = staticServer.address() as AddressInfo;
    // Use a hostname other than localhost / 127.0.0.1 so client-side scan
    // cooldown is exercised in tests (runScan skips cooldown on those hosts).
    await use(`http://127.0.0.1.nip.io:${port}`);
  },

  mockApi: async ({ page }, use) => {
    let next: { status: number; body: string | ScanResponse } | null = null;
    let shouldFail = false;
    const captured: Array<{ url: string; body: any }> = [];
    const leadsCaptured: LeadRequest[] = [];
    const pageviewCaptured: PageviewRequest[] = [];
    const scanEventCaptured: Array<{ url: string; body: any }> = [];
    const clientErrorCaptured: Array<{ url: string; body: any }> = [];

    await page.route('**/api/scan', async (route) => {
      try {
        captured.push({ url: route.request().url(), body: route.request().postDataJSON() });
      } catch {
        captured.push({ url: route.request().url(), body: null });
      }
      if (shouldFail) {
        await route.abort('failed');
        return;
      }
      if (!next) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'no mock queued for this test' }),
        });
        return;
      }
      const bodyStr = typeof next.body === 'string' ? next.body : JSON.stringify(next.body);
      await route.fulfill({
        status: next.status,
        contentType: 'application/json',
        body: bodyStr,
      });
    });

    await page.route('**/api/v1/leads', async (route) => {
      try {
        leadsCaptured.push({ url: route.request().url(), body: route.request().postDataJSON() });
      } catch {
        leadsCaptured.push({ url: route.request().url(), body: null });
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true }),
      });
    });

    await page.route('**/api/v1/scan-event', async (route) => {
      try {
        scanEventCaptured.push({ url: route.request().url(), body: route.request().postDataJSON() });
      } catch {
        scanEventCaptured.push({ url: route.request().url(), body: null });
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
    });

    await page.route('**/api/v1/client-error', async (route) => {
      try {
        clientErrorCaptured.push({ url: route.request().url(), body: route.request().postDataJSON() });
      } catch {
        clientErrorCaptured.push({ url: route.request().url(), body: null });
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
    });

    await page.route('**/api/v1/pageview', async (route) => {
      // sendBeacon sends a Blob payload; postDataJSON() parses it if the
      // content-type is application/json (which the client explicitly sets).
      let body: any = null;
      try {
        body = route.request().postDataJSON();
      } catch {
        // Fall back to raw text — some browsers/transport paths leave
        // the body as a string instead of parsed JSON.
        try {
          const raw = route.request().postData();
          body = raw ? JSON.parse(raw) : null;
        } catch {
          body = null;
        }
      }
      pageviewCaptured.push({ url: route.request().url(), body });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true }),
      });
    });

    const api: MockApi = {
      respondWith(body, status = 200) {
        next = { status, body };
        shouldFail = false;
      },
      respondError(status, body = '') {
        next = { status, body };
        shouldFail = false;
      },
      fail() {
        shouldFail = true;
        next = null;
      },
      requests() {
        return [...captured];
      },
      leadsRequests() {
        return [...leadsCaptured];
      },
      pageviewRequests() {
        return [...pageviewCaptured];
      },
      scanEventRequests() {
        return [...scanEventCaptured];
      },
      clientErrorRequests() {
        return [...clientErrorCaptured];
      },
    };
    await use(api);
  },
});

export { expect };

export const SAMPLE_FINDINGS_RESPONSE: ScanResponse = {
  url: 'https://example.com',
  elapsed: '12.3',
  posture: [
    { rule: 'Consent Management', status: 'fail' },
    { rule: 'Cookie Compliance', status: 'fail' },
    { rule: 'Notice Requirements', status: 'clear' },
  ],
  posture_score: {
    regulation: 'DPDP',
    brand: 'Surface Posture',
    surface: 'website',
    rule_pack_id: 'juro-tier1-surface@1.0.0',
    rule_pack_sha: 'sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcd',
    score: 20,
    rules_total: 3,
    rules_passed: 1,
    weighted_total: 10,
    weighted_passed: 2,
    scope_statement: 'Tier 1 surface scan: public-website checks only — consent banner, analytics-before-consent, and cookies-before-consent.',
    scanned_at: '2026-05-02T12:00:00Z',
  },
  findings: [
    {
      id: 'F-001',
      sev: 'critical',
      title: 'Analytics scripts fire before consent',
      desc: 'GA fires on page load before consent banner is shown.',
      rule: 'DPDP § 5',
      location: 'example.com',
      remediation: 'Block tags until explicit consent is granted.',
    },
    {
      id: 'F-002',
      sev: 'high',
      title: 'No Reject All button on first layer',
      desc: 'Consent banner requires multiple clicks to reject.',
      rule: 'GDPR Art. 7',
      location: 'example.com',
      remediation: 'Add a visible Reject All button.',
    },
    {
      id: 'F-003',
      sev: 'high',
      title: 'Tracking cookie before consent',
      desc: '_fbp set prior to banner interaction.',
      rule: 'DPDP § 6',
      location: 'example.com',
      remediation: 'Gate analytics cookies behind consent.',
    },
  ],
};

export const EMPTY_FINDINGS_RESPONSE: ScanResponse = {
  url: 'https://abhyaas.org',
  elapsed: '9.9',
  posture: [
    { rule: 'Consent Management', status: 'clear' },
    { rule: 'Cookie Compliance', status: 'clear' },
    { rule: 'Notice Requirements', status: 'clear' },
  ],
  posture_score: {
    regulation: 'DPDP',
    brand: 'Surface Posture',
    surface: 'website',
    rule_pack_id: 'juro-tier1-surface@1.0.0',
    rule_pack_sha: 'sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcd',
    score: 100,
    rules_total: 3,
    rules_passed: 3,
    weighted_total: 10,
    weighted_passed: 10,
    scope_statement: 'Tier 1 surface scan: public-website checks only — consent banner, analytics-before-consent, and cookies-before-consent.',
    scanned_at: '2026-05-02T12:00:00Z',
  },
  findings: [],
};

/**
 * Response that includes an EU AI Act posture score entry (score 0 — AIACT-50-001
 * fired) alongside the existing DPDP posture_score. Mirrors what the backend
 * returns when an AI surface widget is detected on the scanned domain.
 */
export const AIACT_FINDINGS_RESPONSE: ScanResponse = {
  ...SAMPLE_FINDINGS_RESPONSE,
  posture_scores: [
    {
      regulation: 'EU AI Act',
      brand: 'Surface Posture',
      surface: 'website',
      rule_pack_id: 'juro-aiact-art50-surface@1.1.0',
      rule_pack_sha: 'sha256:abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789',
      score: 0,
      rules_total: 1,
      rules_passed: 0,
      weighted_total: 4,
      weighted_passed: 0,
      scope_statement: 'EU AI Act Art. 50 surface probe: checks for AI chatbot/assistant widgets lacking a transparency disclosure label.',
      scanned_at: '2026-05-02T12:00:00Z',
    },
  ],
  findings: [
    ...(SAMPLE_FINDINGS_RESPONSE.findings ?? []),
    {
      id: 'F-004',
      sev: 'high',
      title: 'AI chatbot widget detected — no Art. 50 transparency label',
      desc: 'A chat widget matching known AI assistant patterns was detected. No disclosure informing users they are interacting with an AI system was found, as required by EU AI Act Art. 50(1).',
      rule: 'AIACT-50-001',
      location: 'example.com',
      remediation: 'Add a visible disclosure label near your chat or AI assistant widget informing users they are interacting with an AI system, as required by EU AI Act Art. 50(1).',
    },
  ],
};

/**
 * Returns a SAMPLE_FINDINGS_RESPONSE-shaped payload with cached:true and a
 * scanned_at timestamp `agoMin` minutes before now (UTC, server format
 * 'YYYY-MM-DD HH:MM:SS'). Used to drive the "Scanned N min ago" badge.
 */
export function makeCachedResponse(agoMin: number): ScanResponse {
  const t = new Date(Date.now() - agoMin * 60_000)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ');
  return {
    ...SAMPLE_FINDINGS_RESPONSE,
    cached: true,
    scanned_at: t,
  };
}
