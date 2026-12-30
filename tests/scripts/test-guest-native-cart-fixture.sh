#!/usr/bin/env bash
# Disposable synthetic MySQL + Redis only; no live DB, checkout order, deploy or real payment.
set -euo pipefail
[[ ${MISHOP_GUEST_CUSTOM_CART_FIXTURE:-} == 1 ]] || { echo 'Set MISHOP_GUEST_CUSTOM_CART_FIXTURE=1 explicitly.'; exit 2; }
cd "$(dirname "$0")/../.."
WORK=$(mktemp -d /tmp/mishop-native-guest.XXXXXX)
DBNAME="mishop-guest-db-$(basename "$WORK")"; RNAME="mishop-guest-redis-$(basename "$WORK")"; PW=$(openssl rand -hex 16)
cleanup(){ docker rm -f "$DBNAME" "$RNAME" >/dev/null 2>&1 || true; rm -rf "$WORK"; }; trap cleanup EXIT
docker image inspect mysql:latest redis:latest >/dev/null
docker run --pull never --rm -d --name "$DBNAME" --memory=1g --cpus=1 --tmpfs /var/lib/mysql:rw,size=600m -e MYSQL_ROOT_PASSWORD="$PW" -e MYSQL_ROOT_HOST=% -e MYSQL_DATABASE=mishop_test -p 127.0.0.1::3306 mysql:latest >/dev/null
docker run --pull never --rm -d --name "$RNAME" --memory=256m --cpus=.5 -p 127.0.0.1::6379 redis:latest redis-server --save "" --appendonly no --maxmemory 128mb --maxmemory-policy noeviction >/dev/null
DBPORT=$(docker port "$DBNAME" 3306/tcp | awk -F: '{print $NF}'); RPORT=$(docker port "$RNAME" 6379/tcp | awk -F: '{print $NF}'); [[ $DBPORT != 3306 && $RPORT != 6379 && -n $DBPORT && -n $RPORT ]]
export DATABASE_URL="mysql://root:$PW@127.0.0.1:$DBPORT/mishop_test" REDIS_URL="redis://127.0.0.1:$RPORT/0" MISHOP_NATIVE_TEST=1 MISHOP_NATIVE_CHECKOUT_TEST=1 MISHOP_GUEST_CUSTOM_CART_FIXTURE=1
export EMPTY_CHECKOUT_DATABASE_URL="$DATABASE_URL" MISHOP_NATIVE_TEST_ORIGIN=http://127.0.0.1:39996 MISHOP_NATIVE_CHECKOUT_PROFILE_FILE="$WORK/profile.json" MISHOP_NATIVE_TEST_RENDER_SECRET="$(openssl rand -hex 32)" AUTH_SECRET="$(openssl rand -hex 32)"
unset VERCEL MISHOP_NATIVE_CHECKOUT_ENABLED MISHOP_NATIVE_CHECKOUT_LOCAL
for i in $(seq 1 80); do if docker exec -e MYSQL_PWD="$PW" "$DBNAME" mysql -uroot -e 'USE mishop_test; SELECT 1' >/dev/null 2>&1; then break; fi; sleep 1; done
node_modules/.bin/vpx tests/scripts/test-native-customization-fixture.ts
node_modules/.bin/vpx tests/scripts/test-native-rich-fixture.ts
node_modules/.bin/vp test src/modules/cart/guest-native-cart.integration.test.ts
