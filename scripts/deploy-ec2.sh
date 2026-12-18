#!/usr/bin/env bash
# Deploy the static site to the prod EC2 box (Caddy serves it from Mumbai).
# BL-OPS-089. Mirrors exactly what GitHub Pages publishes: the tracked tree
# of a commit, minus .github (upload-pages-artifact drops it too).
#
# Usage: scripts/deploy-ec2.sh [git-ref]   (default: origin/main)
# Needs: Tailscale up, SSH access to the box (JURO_EC2_KEY, JURO_EC2_HOST).
#
# Layout on the box:
#   ~/juro-web-site/releases/<sha>/   one dir per deploy
#   ~/juro-web-site/current  ->  releases/<sha>   (atomic symlink swap)
# Normal deploys need nothing: the box pulls main every 2 min
# (deploy/ec2/pull-deploy.sh). Use this script to roll back or pin a ref:
# it writes ~/juro-web-site/PIN, which pauses the timer. Unpin with:
#   ssh <box> rm ~/juro-web-site/PIN
set -euo pipefail

REF="${1:-origin/main}"
KEY="${JURO_EC2_KEY:-$HOME/git/amazonkey/Arshdeep-nasscom-rotated-2026-09-15.pem}"
HOST="${JURO_EC2_HOST:-ec2-user@100.99.106.52}"
KEEP=5

cd "$(git rev-parse --show-toplevel)"
git fetch -q origin
SHA="$(git rev-parse --short=12 "$REF^{commit}")"
echo "Deploying $REF ($SHA) to $HOST"

# Runs on the box; the tar stream arrives on stdin.
read -r -d '' REMOTE <<'EOF' || true
set -euo pipefail
BASE="$HOME/juro-web-site"
DEST="$BASE/releases/$SHA"
mkdir -p "$BASE/releases"
if [ ! -d "$DEST" ]; then
  TMP="$(mktemp -d "$BASE/releases/.incoming.XXXXXX")"
  tar -x -C "$TMP"
  chmod -R a+rX "$TMP"
  mv "$TMP" "$DEST"
else
  cat >/dev/null
fi
test -f "$DEST/index.html"
ln -sfn "releases/$SHA" "$BASE/current.new"
mv -T "$BASE/current.new" "$BASE/current"
touch "$BASE/PIN"
echo "current -> $(readlink "$BASE/current") (PINNED: auto-deploy paused until ~/juro-web-site/PIN is removed)"
cd "$BASE/releases"
ls -1t | grep -v "^$SHA\$" | tail -n +"$KEEP" | xargs -r rm -rf
EOF

git archive --format=tar "$SHA" -- . ':(exclude).github' \
  | ssh -i "$KEY" "$HOST" "SHA=$SHA KEEP=$KEEP bash -c $(printf %q "$REMOTE")"
