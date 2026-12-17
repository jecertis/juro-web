#!/usr/bin/env bash
# Runs ON the prod box every 2 min (juro-web-site-pull.timer). BL-OPS-089.
# Pulls jecertis/juro-web main (public repo, no credentials), waits for
# every CI check on that commit to pass, then swaps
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

# CI is the gate: deploy only once every check run on this commit has
# finished and none failed. Pending -> try again next tick; red -> stay on
# the current release. The GitHub Pages "deploy" job itself is ignored.
# Public repo: unauthenticated API, called only while a new commit waits.
FULL="$(git -C "$REPO" rev-parse main)"
VERDICT="$(curl -fsS --max-time 20 -H 'Accept: application/vnd.github+json' \
  "https://api.github.com/repos/jecertis/juro-web/commits/$FULL/check-runs?per_page=100" \
  | python3 -c '
import json, sys
runs = [r for r in json.load(sys.stdin)["check_runs"] if r["name"] != "deploy"]
if not runs:
    print("pending")
elif any(r["status"] != "completed" for r in runs):
    print("pending")
elif all(r["conclusion"] in ("success", "skipped", "neutral") for r in runs):
    print("green")
else:
    print("red: " + ", ".join(r["name"] + "=" + str(r["conclusion"]) for r in runs if r["conclusion"] not in ("success", "skipped", "neutral")))
')" || { echo "juro-web-site: CI status lookup failed for $SHA, will retry"; exit 0; }

case "$VERDICT" in
  green) ;;
  pending) echo "juro-web-site: $SHA waiting for CI"; exit 0 ;;
  *) echo "juro-web-site: NOT deploying $SHA, CI $VERDICT"; exit 0 ;;
esac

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
