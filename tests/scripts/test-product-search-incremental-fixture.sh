#!/usr/bin/env bash
# Focused regression suite against fresh disposable loopback MySQL + Redis
# Search. Uses the real baseline schema, not a synthetic partial admin schema.
set -euo pipefail
[[ ${MISHOP_PRODUCT_SEARCH_FIXTURE:-} == 1 ]] || { echo 'Set MISHOP_PRODUCT_SEARCH_FIXTURE=1 explicitly.'; exit 2; }
cd "$(dirname "$0")/../.."
NAME="mishop-incremental-search-$$"; RNAME="$NAME-redis"; PW=$(openssl rand -hex 20)
cleanup(){ docker rm -f "$RNAME" >/dev/null 2>&1 || true; docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT
docker image inspect mysql:latest >/dev/null
docker image inspect redis:latest >/dev/null
docker run --pull never --rm -d --name "$NAME" --memory=1g --cpus=1.5 --tmpfs /var/lib/mysql:rw,size=700m -e MYSQL_ROOT_PASSWORD="$PW" -e MYSQL_ROOT_HOST=% -e MYSQL_DATABASE=mishop_test -p 127.0.0.1::3306 mysql:latest >/dev/null
DBPORT=$(docker port "$NAME" 3306/tcp | awk -F: '{print $NF}')
[[ -n $DBPORT && $DBPORT != 3306 ]]
export DATABASE_URL="mysql://root:$PW@127.0.0.1:$DBPORT/mishop_test" EMPTY_CHECKOUT_DATABASE_URL="mysql://root:$PW@127.0.0.1:$DBPORT/mishop_test"
for i in $(seq 1 90); do if docker exec -e MYSQL_PWD="$PW" "$NAME" mysql -uroot -e 'USE mishop_test; SELECT 1' >/dev/null 2>&1; then break; fi; sleep 1; done
docker exec -i -e MYSQL_PWD="$PW" "$NAME" mysql -uroot mishop_test < migrations/000-base-schema.sql
docker run --pull never --rm -d --name "$RNAME" --memory=768m --cpus=1.5 --tmpfs /data:rw,size=64m -p 127.0.0.1::6379 redis:latest redis-server --save "" --appendonly no --maxmemory 512mb --maxmemory-policy noeviction >/dev/null
RPORT=$(docker port "$RNAME" 6379/tcp | awk -F: '{print $NF}')
[[ -n $RPORT && $RPORT != 6379 ]]
export REDIS_URL="redis://127.0.0.1:$RPORT/0"
for i in $(seq 1 40); do if docker exec "$RNAME" redis-cli PING >/dev/null 2>&1; then break; fi; sleep 1; done
docker exec "$RNAME" redis-cli COMMAND INFO FT.SEARCH | grep -qi 'ft.search'
node_modules/.bin/vpx tests/scripts/test-product-search-seed.ts
node_modules/.bin/vp test src/modules/products/redis-search.test.ts --run
node_modules/.bin/vp test src/modules/products/search-db.test.ts --run
