# Runbook: security headers for jurocompliant.com via Cloudflare (BL-MKT-134)

Owner: founder (DNS and Cloudflare account). Page changes are in the PR `tara/bl-mkt-134-own-site-scan`.

## Why

GitHub Pages cannot set response headers. Our own DPDP scan flags the site for a missing `Content-Security-Policy` and `Referrer-Policy`. Putting Cloudflare (free plan) in front of GitHub Pages lets us add both headers. The scanner (`juro/src/scanner/web.ts`) counts `Content-Security-Policy-Report-Only` as present, so the CSP finding clears from day one, including during the 7-day trial.

## Warning

jurocompliant.com was parked for two days in September 2026 after a registrar lapse. Change only what this runbook lists at the registrar (the nameservers, and DNSSEC if it is on). Do not touch renewal, contacts, transfer lock or any other setting. Keep the registrar login and the current DNS zone export somewhere safe before starting.

## Values to use

Content-Security-Policy (also in `scripts/csp-policy.txt`, the single source):

```
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self'; connect-src 'self' https://api.jurocompliant.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'
```

Referrer-Policy:

```
strict-origin-when-cross-origin
```

Why each part is needed: `img-src https:` because the scan result shows the scanned site's favicon from that site's own origin; `blob:` for the generated share image; `style-src 'unsafe-inline'` because pages carry `<style>` blocks and `style=` attributes (scripts are strict: no inline script, no `unsafe-inline`, no hashes); `connect-src` is the API only.

Not covered yet: `/start/` and `/account/` (on branch `tara/bl-mkt-133-flow-v2-demo`, not on main). They must get the cookie notice include and a CSP check (`node scripts/csp-check.mjs`) before the policy is enforced.

## Before you start

1. Confirm GitHub Pages is healthy: repo Settings > Pages shows custom domain `jurocompliant.com`, "DNS check successful", and "Enforce HTTPS" ticked. Do not proceed if the certificate is not issued.
2. Export the current DNS zone from the registrar or current DNS host (zone file or screenshots). Write down every record: A and AAAA for the apex, CNAME for `www`, MX, SPF/DKIM/DMARC TXT records, verification TXT records, and any `api`, `workplace` or other subdomain records.
3. Check DNSSEC at the registrar. If DNSSEC (a DS record) is on, turn it off at the registrar and wait for the old DS TTL before changing nameservers, or resolution breaks. Re-enable it from Cloudflare (DNS > Settings > DNSSEC) once the new nameservers are live.
4. Pick a quiet time. Nameserver changes can take minutes to 48 hours.

## Step 1: add the site to Cloudflare

1. Cloudflare dashboard > Add a domain > `jurocompliant.com` > Free plan.
2. Let Cloudflare scan and import records. Then compare, record by record, against your export from "Before you start". Add anything missing; fix anything different. Values must be identical (same targets, same priorities for MX, same TXT text). Email (MX, SPF, DKIM, DMARC) is the usual casualty, so check it twice.
3. Proxy status (orange or grey cloud):
   - Apex `jurocompliant.com` and `www`: Proxied (orange). Headers only apply to proxied records.
   - `api.jurocompliant.com`, `workplace.jurocompliant.com` and every other host that is not on GitHub Pages: DNS only (grey). The Cloudflare proxy times out around 100 seconds and scans can run long, and these hosts are not part of this change.
   - MX and TXT records are always DNS only.
4. SSL/TLS > Overview: set the mode to Full (strict). Never Flexible: Flexible causes redirect loops with GitHub Pages "Enforce HTTPS". Use Full (strict) because GitHub Pages already holds a valid certificate for the domain.
5. SSL/TLS > Edge Certificates: turn on "Always Use HTTPS". Leave HSTS off for now.
6. Leave caching at defaults. Do not enable Rocket Loader, Auto Minify or Email Address Obfuscation (they inject inline scripts that the CSP would block). Under Speed > Optimization, confirm Rocket Loader is Off. Under Scrape Shield, turn Email Address Obfuscation Off.

## Step 2: change nameservers at the registrar

1. Cloudflare shows two nameservers for the site. At the registrar, replace the existing nameservers with those two. Change nothing else.
2. In Cloudflare, press "Check nameservers". Status becomes Active (minutes to hours).
3. Keep GitHub Pages as is: custom domain stays `jurocompliant.com`, HTTPS stays enforced. If GitHub shows a certificate warning for a while after the switch, wait; do not remove the custom domain.

## Step 3: verify the site still works (before adding headers)

```
curl -sI https://jurocompliant.com/ | head -15          # expect 200, server: cloudflare, cf-ray present
curl -sI https://www.jurocompliant.com/ | head -5       # expect 301 to the apex or 200
dig +short NS jurocompliant.com @1.1.1.1                # Cloudflare nameservers
dig +short NS jurocompliant.com @8.8.8.8                # same answer from a second resolver
dig +short MX jurocompliant.com @1.1.1.1                # unchanged from your export
dig +short TXT jurocompliant.com @8.8.8.8               # SPF and verification records intact
curl -sI https://api.jurocompliant.com/ | head -5       # still answers; no cf-ray (DNS only)
```

Open the homepage, run one scan, open /pricing.html. Send a test email to and from the domain mailbox.

## Step 4: add the headers (report-only first)

Cloudflare dashboard > the site > Rules > Transform Rules > Modify Response Header > Create rule.

Rule name: `Security headers (report-only trial)`. When incoming requests match: Custom filter expression, `Hostname equals jurocompliant.com` OR `Hostname equals www.jurocompliant.com`. Then:

- Set static: header name `Content-Security-Policy-Report-Only`, value = the CSP string above.
- Add another action: Set static, header name `Referrer-Policy`, value `strict-origin-when-cross-origin`.

Deploy. Verify:

```
curl -sI https://jurocompliant.com/ | grep -i -E 'content-security-policy|referrer-policy'
```

Run the scan at https://jurocompliant.com/dpdp/ against jurocompliant.com: the missing CSP and Referrer-Policy findings should be gone. The consent-mechanism finding clears once this PR is deployed.

Report-only does not block anything. Browsers log violations in the console (DevTools > Console, lines starting "[Report Only]"). For 7 days, open the homepage, /dpdp/, /soc2/, /pricing.html, one blog post and a scan result with DevTools open and note any violation. Report any to Tara. Pages not listed in the "Not covered yet" paragraph above were checked locally with zero violations.

## Step 5: enforce (after 7 days with no real violations)

Edit the same rule: rename the first header from `Content-Security-Policy-Report-Only` to `Content-Security-Policy` (same value). Keep `Referrer-Policy`. Deploy, then repeat the `curl -sI` check and click through the homepage, one scan, /pricing.html and a blog post.

If a legitimate feature breaks, switch the header name back to `Content-Security-Policy-Report-Only` first (instant), then tell Tara.

## Rollback

Fastest, no DNS change: delete or disable the Transform Rule. Headers disappear within about a minute; the site keeps working through Cloudflare.

Remove Cloudflare from the path (use if the site misbehaves for another reason):

1. DNS > Records: click the orange cloud on the apex and `www` records so they turn grey (DNS only). Traffic goes straight to GitHub Pages again within minutes.
2. Full restore: at the registrar, put the original nameservers back (from the notes taken in "Before you start"), and re-enable DNSSEC with the original DS record if it was on. Verify with the `dig` commands above from two resolvers.

## Verification summary

| Check | Command | Expect |
|---|---|---|
| CSP present | `curl -sI https://jurocompliant.com/ \| grep -i content-security-policy` | the string above |
| Referrer-Policy | `curl -sI https://jurocompliant.com/ \| grep -i referrer-policy` | `strict-origin-when-cross-origin` |
| Nameservers, resolver 1 | `dig +short NS jurocompliant.com @1.1.1.1` | Cloudflare pair |
| Nameservers, resolver 2 | `dig +short NS jurocompliant.com @8.8.8.8` | Cloudflare pair |
| Mail records | `dig +short MX jurocompliant.com @1.1.1.1` | same as export |
| Self-scan | scan jurocompliant.com at /dpdp/ | no CSP, Referrer-Policy or consent-mechanism findings |

## Local testing (for Tara)

```
python3 scripts/serve-with-headers.py --port 8080          # add --report-only to mimic step 4
node scripts/csp-check.mjs http://jurocompliant.test:8080   # zero violations expected
JURO_TEST_CSP=1 npx playwright test --project=chromium      # e2e suite fails on any CSP violation
```

Editing `scripts/csp-policy.txt` is how the policy changes; paste the new string into the Cloudflare rule at the same time.
