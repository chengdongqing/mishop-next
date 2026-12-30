#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
SRC="$PWD"
TMP="$(mktemp -d /tmp/mishop-auth-ui.XXXXXX)"
APP="$TMP/app"
mkdir "$APP"
PID=""
cleanup(){ if [ -n "$PID" ]; then kill "$PID" 2>/dev/null || true; wait "$PID" 2>/dev/null || true; fi; rm -rf "$TMP"; }
trap cleanup EXIT
rsync -a --exclude=node_modules --exclude=.next --exclude=.git --exclude=.idea --exclude='.env*' --exclude='/public/uploads/' --exclude='/public/pod-plugin-assets/' --exclude='/.mishop-import-snapshots.json' "$SRC/" "$APP/"
cp -cR "$SRC/node_modules" "$APP/node_modules"
cd "$APP"
export PORT="$(node -e 'let s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')"
export AUTH_URL="http://127.0.0.1:$PORT"
export MISHOP_AUTH_TEST_ORIGIN="$AUTH_URL"
export AUTH_SECRET="$(openssl rand -hex 32)" AUTH_TRUST_HOST=true NEXT_TELEMETRY_DISABLED=1
export DATABASE_URL="mysql://root:fixture@127.0.0.1:9/mishop_test" REDIS_URL="redis://127.0.0.1:9"
export AUTH_GITHUB_ID="" AUTH_GITHUB_SECRET="" AUTH_GOOGLE_ID="" AUTH_GOOGLE_SECRET="" AUTH_WECHAT_ID="" AUTH_WECHAT_SECRET="" AUTH_WECHAT_ORIGIN="" AUTH_ALIPAY_ID="" AUTH_ALIPAY_PRIVATE_KEY="" AUTH_ALIPAY_PUBLIC_KEY="" AUTH_ALIPAY_ORIGIN="" SMTP_HOST=""
node_modules/.bin/next dev --hostname 127.0.0.1 --port "$PORT" >"$TMP/server.log" 2>&1 &
PID=$!
for attempt in $(seq 1 60); do
  if curl -fsS "$AUTH_URL/api/auth/providers" >/dev/null 2>&1; then break; fi
  if ! kill -0 "$PID" 2>/dev/null; then tail -50 "$TMP/server.log"; exit 1; fi
  sleep 1
done
if ! node "${MISHOP_AUTH_BROWSER_SCRIPT:-tests/scripts/test-auth-ui-browser.mjs}"; then tail -70 "$TMP/server.log"; exit 1; fi
