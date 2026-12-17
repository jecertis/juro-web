#!/usr/bin/env bash
# Runs ON the prod box every 2 min (juro-web-site-pull.timer). BL-OPS-089.
# Pulls jecertis/juro-web main (public repo, no credentials) and swaps
# ~/juro-web-site/current to it atomically. Publishes the same tree GitHub
# Pages does: every tracked file except .github/.
#
# Pin / rollback: scripts/deploy-ec2.sh <sha> from a laptop pins that release
# (writes ~/juro-web-site/PIN); this timer does nothing while PIN exists.
# Unpin: rm ~/juro-web-site/PIN
set -euo pipefail

BASE="$HOME/juro-web-site"
REPO="$BASE/repo.git"
KEEP=5

[ -e "$BASE/PIN" ] && exit 0
mkdir -p "$BASE/releases"
[ -d "$REPO" ] || git clone -q --bare https://github.com/jecertis/juro-web.git "$REPO"
git -C "$REPO" fetch -q https://github.com/jecertis/juro-web.git '+refs/heads/main:refs/heads/main'

SHA="$(git -C "$REPO" rev-parse --short=12 main)"
[ "$(readlink "$BASE/current" 2>/dev/null || true)" = "releases/$SHA" ] && exit 0

DEST="$BASE/releases/$SHA"
if [ ! -d "$DEST" ]; then
  TMP="$(mktemp -d "$BASE/releases/.incoming.XXXXXX")"
  git -C "$REPO" archive --format=tar main -- . ':(exclude).github' | tar -x -C "$TMP"
  chmod -R a+rX "$TMP"
  mv "$TMP" "$DEST"
fi
test -f "$DEST/index.html"
ln -sfn "releases/$SHA" "$BASE/current.new"
mv -T "$BASE/current.new" "$BASE/current"
echo "juro-web-site: current -> releases/$SHA"

cd "$BASE/releases"
ls -1t | grep -v "^$SHA\$" | tail -n +"$KEEP" | xargs -r rm -rf
