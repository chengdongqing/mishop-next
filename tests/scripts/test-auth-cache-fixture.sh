#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
D=mishop-auth-cache-db-$$; R=mishop-auth-cache-redis-$$; PW=$(openssl rand -hex 16)
export AUTH_FIXTURE_STATE=/tmp/mishop-auth-restart-$$.json
trap 'docker rm -f "$D" "$R" >/dev/null 2>&1||true;rm -f "$AUTH_FIXTURE_STATE"' EXIT
docker run --pull never --rm -d --name "$D" --memory=1g --cpus=1.5 --tmpfs /var/lib/mysql:rw,size=700m -e MYSQL_ROOT_PASSWORD="$PW" -e MYSQL_ROOT_HOST=% -e MYSQL_DATABASE=mishop_test -p 127.0.0.1::3306 mysql:latest >/dev/null
docker run --pull never -d --name "$R" --memory=128m --cpus=.5 -p 127.0.0.1::6379 redis:latest redis-server --save "" --appendonly no >/dev/null
for i in $(seq 1 90);do docker exec -e MYSQL_PWD="$PW" "$D" mysql -uroot -e 'SELECT 1' >/dev/null 2>&1&&break;sleep 1;done
DPORT=$(docker port "$D" 3306/tcp|tail -1|cut -d: -f2); RPORT=$(docker port "$R" 6379/tcp|tail -1|cut -d: -f2)
export DATABASE_URL="mysql://root:$PW@127.0.0.1:$DPORT/mishop_test" REDIS_URL="redis://127.0.0.1:$RPORT" MISHOP_AUTH_CACHE_FIXTURE=1 MISHOP_SEED_ADMIN_EMAIL=auth-cache-fixture@example.test MISHOP_SEED_ADMIN_PASSWORD=FixtureAuth12345 AUTH_TRUST_HOST=true AUTH_SECRET="$(openssl rand -hex 32)" AUTH_URL=http://127.0.0.1:39992 NODE_ENV=development
node_modules/.bin/vpx scripts/initialize-database.ts
node_modules/.bin/vpx tests/scripts/test-auth-cache-fixture.ts pre
docker restart -t 0 "$R" >/dev/null
for i in $(seq 1 25);do docker exec "$R" redis-cli ping 2>/dev/null|grep -q PONG&&break;sleep 1;done
RPORT=$(docker port "$R" 6379/tcp|tail -1|cut -d: -f2); export REDIS_URL="redis://127.0.0.1:$RPORT"
node_modules/.bin/vpx tests/scripts/test-auth-cache-fixture.ts post
node_modules/.bin/vp test src/modules/auth/session-mutations-cache.integration.test.ts src/modules/auth/handlers.test.ts --maxWorkers=1
