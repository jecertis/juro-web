#!/usr/bin/env python3
"""Serve the repo like GitHub Pages, plus the security headers Cloudflare will add.

Usage: python3 scripts/serve-with-headers.py [--port 8080] [--report-only] [--extra-connect "http://localhost:3000"]

Headers come from scripts/csp-policy.txt, the single source for the policy
that goes into the Cloudflare rule (docs/ops/cloudflare-headers.md).
Directory URLs resolve to index.html and extensionless URLs to .html, as on
GitHub Pages. BL-MKT-134.
"""
import argparse, mimetypes, os, sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ap = argparse.ArgumentParser()
ap.add_argument('--port', type=int, default=8080)
ap.add_argument('--bind', default='127.0.0.1')
ap.add_argument('--report-only', action='store_true')
ap.add_argument('--extra-connect', default='', help='extra connect-src origins (local testing only)')
args = ap.parse_args()
POLICY = open(os.path.join(ROOT, 'scripts', 'csp-policy.txt')).read().strip()
if args.extra_connect:
    POLICY = POLICY.replace("connect-src 'self'", "connect-src 'self' " + args.extra_connect)
HEADER = 'Content-Security-Policy-Report-Only' if args.report_only else 'Content-Security-Policy'

class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)
    def translate_path(self, path):
        p = super().translate_path(path.split('?')[0].split('#')[0])
        if os.path.isdir(p): return os.path.join(p, 'index.html')
        if not os.path.exists(p) and os.path.exists(p + '.html'): return p + '.html'
        return p
    def end_headers(self):
        self.send_header(HEADER, POLICY)
        self.send_header('Referrer-Policy', 'strict-origin-when-cross-origin')
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
    def log_message(self, *a): pass

if __name__ == '__main__':
    print(f'serving {ROOT} on http://{args.bind}:{args.port} with {HEADER}', file=sys.stderr)
    ThreadingHTTPServer((args.bind, args.port), H).serve_forever()
