#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=mishop-launch-db-$$; R=mishop-launch-redis-$$; PW=$(openssl rand -hex 12)
cleanup(){ docker rm -f "$DB" "$R" >/dev/null 2>&1 || true; }
trap cleanup EXIT
docker run --pull never --rm -d --name "$DB" --memory=1g --cpus=1 --tmpfs /var/lib/mysql:rw,size=600m -e MYSQL_ROOT_PASSWORD="$PW" -e MYSQL_ROOT_HOST=% -e MYSQL_DATABASE=mishop_launch_fixture -p 127.0.0.1::3306 mysql:latest >/dev/null
docker run --pull never --rm -d --name "$R" --memory=256m --cpus=.5 --tmpfs /data:rw,size=32m -p 127.0.0.1::6379 redis:latest redis-server --save "" --appendonly no >/dev/null
for i in $(seq 1 90); do
  if docker exec -e MYSQL_PWD="$PW" "$DB" mysql -uroot -e 'SELECT 1' >/dev/null 2>&1; then break; fi
  sleep 1
done
PORT=$(docker port "$DB" 3306/tcp | sed 's/.*://'); RP=$(docker port "$R" 6379/tcp | sed 's/.*://')
export DATABASE_URL="mysql://root:$PW@127.0.0.1:$PORT/mishop_launch_fixture" REDIS_URL="redis://127.0.0.1:$RP/0" MISHOP_LAUNCH_FIXTURE=1
MYSQL=(docker exec -e MYSQL_PWD="$PW" -i "$DB" mysql -uroot mishop_launch_fixture)
for migration in migrations/[0-9][0-9][0-9]-*.sql; do "${MYSQL[@]}" < "$migration"; done
./node_modules/.bin/vp test --run --maxWorkers=1 src/modules/product-launch/policy.test.ts src/modules/product-launch/integration.test.ts

"${MYSQL[@]}" -e 'CREATE DATABASE mishop_test'
export EMPTY_CHECKOUT_DATABASE_URL="mysql://root:$PW@127.0.0.1:$PORT/mishop_test" TEST_DATABASE_URL="mysql://root:$PW@127.0.0.1:$PORT/mishop_test"
./node_modules/.bin/vp test --run --maxWorkers=1 src/modules/orders/create.test.ts src/modules/cart/persistence.test.ts src/modules/cart/client.test.ts
