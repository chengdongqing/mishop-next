#!/usr/bin/env bash
# Never use an existing database, Redis instance, .env values or real payment provider.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=mishop-flash-cart-db-$$; R=mishop-flash-cart-redis-$$; PW=$(openssl rand -hex 12)
cleanup(){ docker rm -f "$DB" "$R" >/dev/null 2>&1 || true; }
trap cleanup EXIT
[[ ${MISHOP_RUN_FLASH_CART_FIXTURE:-} == 1 ]] || { echo 'Set MISHOP_RUN_FLASH_CART_FIXTURE=1 explicitly.'; exit 2; }
docker run --pull never --rm -d --name "$DB" --memory=1g --cpus=1 --tmpfs /var/lib/mysql:rw,size=600m -e MYSQL_ROOT_PASSWORD="$PW" -e MYSQL_ROOT_HOST=% -e MYSQL_DATABASE=mishop_test -p 127.0.0.1::3306 mysql:latest >/dev/null
docker run --pull never --rm -d --name "$R" --memory=128m --cpus=.5 --tmpfs /data:rw,size=32m -p 127.0.0.1::6379 redis:latest redis-server --save "" --appendonly no >/dev/null
ready=0
for _ in $(seq 1 90); do
  if docker exec -e MYSQL_PWD="$PW" "$DB" mysql -h127.0.0.1 -uroot -e 'SELECT 1' >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
test "$ready" = 1
PORT=$(docker port "$DB" 3306/tcp | sed 's/.*://'); RP=$(docker port "$R" 6379/tcp | sed 's/.*://')
export DATABASE_URL="mysql://root:$PW@127.0.0.1:$PORT/mishop_test" REDIS_URL="redis://127.0.0.1:$RP/0"
export MISHOP_FLASH_FIXTURE=1 MISHOP_FLASH_CART_FIXTURE=1
export MISHOP_SEED_ADMIN_EMAIL=promo-fixture-owner@example.invalid MISHOP_SEED_ADMIN_PASSWORD=FixturePwd12345 AUTH_SECRET=$(openssl rand -hex 32)
export MISHOP_PAYMENT_ENABLED=false MISHOP_PAYMENT_SIMULATION_ENABLED=false WECHAT_PAY_ENABLED=false ALIPAY_ENABLED=false SMTP_HOST="" AUTH_GITHUB_ID="" AUTH_GOOGLE_ID="" AUTH_WECHAT_ID="" AUTH_ALIPAY_ID=""
node_modules/.bin/vp run db:init
node_modules/.bin/vpx tests/scripts/test-flash-sale-fixture.ts
node_modules/.bin/vpx tests/scripts/test-flash-cart-fixture.ts
# Ordinary and native checkout regression using fresh tables in the same disposable server.
MYSQL=(docker exec -e MYSQL_PWD="$PW" -i "$DB" mysql -uroot)
"${MYSQL[@]}" -e 'DROP DATABASE mishop_test; CREATE DATABASE mishop_test'
export EMPTY_CHECKOUT_DATABASE_URL="$DATABASE_URL" TEST_DATABASE_URL="$DATABASE_URL"
node_modules/.bin/vp test run --maxWorkers=1 src/modules/orders/create.test.ts src/modules/cart/persistence.test.ts src/modules/cart/client.test.ts src/modules/orders/summary.test.ts
