#!/usr/bin/env bash
# Redis-only focused parity + benchmark. No MySQL or Next server.
set -euo pipefail
[[ ${MISHOP_REDIS_SEARCH_BENCH:-} == 1 ]] || { echo 'Set MISHOP_REDIS_SEARCH_BENCH=1 explicitly.'; exit 2; }
cd "$(dirname "$0")/../.."
NAME="mishop-search-benchmark-$(openssl rand -hex 8)"
cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT
docker image inspect redis:latest >/dev/null
docker run --pull never --rm -d --name "$NAME" --memory=768m --cpus=1.5 --tmpfs /data:rw,size=64m -p 127.0.0.1::6379 redis:latest redis-server --save "" --appendonly no --maxmemory 512mb --maxmemory-policy noeviction >/dev/null
RPORT=$(docker port "$NAME" 6379/tcp | awk -F: '{print $NF}')
[[ -n $RPORT && $RPORT != 6379 ]]
export REDIS_URL="redis://127.0.0.1:$RPORT/0" MISHOP_PRODUCT_SEARCH_FIXTURE=1
# Identity used only for key namespace; no DB call in these tests.
export DATABASE_URL="mysql://fixture@127.0.0.1:1/mishop_test"
for i in $(seq 1 40); do
 if docker exec "$NAME" redis-cli PING >/dev/null 2>&1; then break; fi
 sleep 1
done
node_modules/.bin/vp test src/modules/products/redis-search.test.ts --run
node_modules/.bin/vpx tests/performance/benchmark-redis-product-search.ts
