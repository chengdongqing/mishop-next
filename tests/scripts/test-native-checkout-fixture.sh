#!/usr/bin/env bash
# Creates one disposable loopback MySQL and Next test app. No existing DB, credentials,
# env file, payment provider or real user server is used. Requires installed mysql image.
set -euo pipefail
# Do not inherit production infrastructure or feature flags from a login shell.
unset REDIS_URL MISHOP_POD_ORDER_EVENTS_ENABLED MISHOP_POD_ORDER_EVENTS_SCHEMA_READY MISHOP_POD_SSO_ENABLED MISHOP_POD_ENABLED MISHOP_POD_CHECKOUT_ENABLED VERCEL
[[ ${MISHOP_NATIVE_INTEGRATED_TEST:-} == 1 ]] || { echo 'Set MISHOP_NATIVE_INTEGRATED_TEST=1 explicitly.'; exit 2; }
SRC=$(cd "$(dirname "$0")/../.." && pwd)
WORK=$(mktemp -d /tmp/mishop-native-integrated.XXXXXX)
NAME="mishop-native-integrated-$(basename "$WORK" | cut -d. -f2)"
PW=$(openssl rand -hex 20)
APP="$WORK/app"
NEXTPID=''
cleanup() {
  if [[ -n $NEXTPID ]]; then kill "$NEXTPID" 2>/dev/null || true; wait "$NEXTPID" 2>/dev/null || true; fi
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT
mkdir "$APP"
rsync -a --exclude=node_modules --exclude=.next --exclude=.git --exclude=.idea --exclude=.pnpm-store --exclude='.env*' "$SRC/" "$APP/"
cp -cR "$SRC/node_modules" "$APP/node_modules"
cd "$APP"
docker image inspect mysql:latest >/dev/null
docker run --pull never --rm -d --name "$NAME" --memory=1g --cpus=1.5 --tmpfs /var/lib/mysql:rw,size=700m -e MYSQL_ROOT_PASSWORD="$PW" -e MYSQL_ROOT_HOST=% -e MYSQL_DATABASE=mishop_test -p 127.0.0.1::3306 mysql:latest >/dev/null
DBPORT=$(docker port "$NAME" 3306/tcp | awk -F: '{print $NF}')
[[ $DBPORT != 3306 && -n $DBPORT ]]
export DATABASE_URL="mysql://root:$PW@127.0.0.1:$DBPORT/mishop_test" EMPTY_CHECKOUT_DATABASE_URL="mysql://root:$PW@127.0.0.1:$DBPORT/mishop_test" MISHOP_NATIVE_TEST=1 MISHOP_NATIVE_CHECKOUT_TEST=1
for i in $(seq 1 60); do
  if docker exec -e MYSQL_PWD="$PW" "$NAME" mysql -uroot -e 'USE mishop_test; SELECT 1' >/dev/null 2>&1; then break; fi
  sleep 1
done
node_modules/.bin/vpx tests/scripts/test-native-customization-fixture.ts
node_modules/.bin/vpx tests/scripts/test-native-rich-fixture.ts
PORT=$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
export MISHOP_NATIVE_TEST_ORIGIN="http://127.0.0.1:$PORT" MISHOP_NATIVE_CHECKOUT_PROFILE_FILE="$WORK/profile.json" MISHOP_NATIVE_TEST_RENDER_SECRET=$(openssl rand -hex 32) AUTH_SECRET=$(openssl rand -hex 32) AUTH_TRUST_HOST=true MISHOP_TEST_BROWSER_PACKAGE="$APP/package.json"
export MISHOP_NATIVE_TEST_SESSION_TOKEN=$(node --input-type=module -e 'import{encode}from"next-auth/jwt";console.log(await encode({token:{sub:"1",name:"合成管理员",sessionVersion:1},secret:process.env.AUTH_SECRET,salt:"authjs.session-token",maxAge:1800}))')
node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port "$PORT" >"$WORK/next.log" 2>&1 & NEXTPID=$!
for i in $(seq 1 90); do
  if grep -q 'Ready' "$WORK/next.log"; then break; fi
  sleep 1
done
printf 'Synthetic server ready port %s\n' "$PORT"
FAIL=0
run() { echo "=== $* ==="; if ! "$@"; then FAIL=1; fi; }
# Core flow first: simple multiple design binding then rich native preview and proof.
run node_modules/.bin/vpx tests/scripts/test-native-product-binding-browser.ts
run node_modules/.bin/vpx tests/scripts/test-native-rich-preview-browser.ts
if node_modules/.bin/vpx tests/scripts/test-native-print-profile.ts; then
  if node_modules/.bin/vpx tests/scripts/test-native-checkout-browser.ts; then
    run node_modules/.bin/vp test src/modules/customization/native-checkout-db.test.ts
  else FAIL=1; fi
else FAIL=1; fi
run node_modules/.bin/vpx tests/scripts/test-native-mockup-browser.ts
if node_modules/.bin/vpx tests/scripts/test-native-perspective-browser.ts; then
  rm -f "$MISHOP_NATIVE_CHECKOUT_PROFILE_FILE"
  if node_modules/.bin/vpx tests/scripts/test-native-checkout-browser.ts; then
    MISHOP_NATIVE_ADVANCED_CHECKOUT_TEST=1 run node_modules/.bin/vp test src/modules/customization/native-checkout-db.test.ts
  else FAIL=1; fi
else FAIL=1; fi
run node_modules/.bin/vpx tests/scripts/test-native-customization-ui-browser.ts
run node_modules/.bin/vpx tests/scripts/test-admin-localization-browser.ts
if [[ $FAIL != 0 ]]; then tail -65 "$WORK/next.log" | sed -E 's#mysql://[^ ]+#<redacted>#g'; fi
exit "$FAIL"
