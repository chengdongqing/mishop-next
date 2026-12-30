#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
SRC="$PWD"; WORK=$(mktemp -d /tmp/mishop-social-link.XXXXXX); APP="$WORK/app"
NAME="mishop-social-link-$(basename "$WORK" | cut -d. -f2)"
DB="$NAME-mysql"; REDIS="$NAME-redis"; PW=$(openssl rand -hex 12); PID=""
cleanup(){ if [ -n "$PID" ]; then kill "$PID" 2>/dev/null || true; wait "$PID" 2>/dev/null || true; fi; docker rm -f "$DB" "$REDIS" >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT
mkdir "$APP"
rsync -a --exclude=node_modules --exclude=.next --exclude=.git --exclude=.idea --exclude='.env*' --exclude='/public/uploads/' --exclude='/public/pod-plugin-assets/' --exclude='/.mishop-import-snapshots.json' "$SRC/" "$APP/"
cp -cR "$SRC/node_modules" "$APP/node_modules"
cd "$APP"
docker run --pull never --rm -d --name "$DB" --memory=1g --cpus=1 --tmpfs /var/lib/mysql:rw,size=600m -e MYSQL_ROOT_PASSWORD="$PW" -e MYSQL_ROOT_HOST=% -e MYSQL_DATABASE=mishop_test -p 127.0.0.1::3306 mysql:latest >/dev/null
docker run --pull never --rm -d --name "$REDIS" --memory=128m --cpus=.5 -p 127.0.0.1::6379 redis:latest >/dev/null
ready=0
for i in $(seq 1 90); do if docker exec -e MYSQL_PWD="$PW" "$DB" mysql -h127.0.0.1 -uroot -e 'SELECT 1' >/dev/null 2>&1; then ready=1; break; fi; sleep 1; done
test "$ready" = 1
DBPORT=$(docker port "$DB" 3306/tcp | sed 's/.*://'); REDISPORT=$(docker port "$REDIS" 6379/tcp | sed 's/.*://')
export DATABASE_URL="mysql://root:$PW@127.0.0.1:$DBPORT/mishop_test" REDIS_URL="redis://127.0.0.1:$REDISPORT"
export MISHOP_SEED_ADMIN_EMAIL=owner@example.invalid MISHOP_SEED_ADMIN_PASSWORD=FixturePwd12345 AUTH_SECRET=$(openssl rand -hex 32) AUTH_TRUST_HOST=true NEXT_TELEMETRY_DISABLED=1 NODE_ENV=development
export AUTH_GITHUB_ID=fixture-client AUTH_GITHUB_SECRET=fixture-secret AUTH_GOOGLE_ID="" AUTH_GOOGLE_SECRET="" AUTH_WECHAT_ID="" AUTH_WECHAT_SECRET="" AUTH_WECHAT_ORIGIN="" AUTH_ALIPAY_ID="" AUTH_ALIPAY_PRIVATE_KEY="" AUTH_ALIPAY_PUBLIC_KEY="" AUTH_ALIPAY_ORIGIN="" SMTP_HOST="" MISHOP_PAYMENT_ENABLED=false MISHOP_PAYMENT_SIMULATION_ENABLED=false
node_modules/.bin/vp run db:init
docker exec -e MYSQL_PWD="$PW" "$DB" mysql -uroot mishop_test -e "INSERT INTO oauth_accounts(provider,provider_account_id,user_id) VALUES ('github','8200001',1)"
PORT=$(node -e 'let s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
export AUTH_URL="http://127.0.0.1:$PORT" MISHOP_LINK_TEST_ORIGIN="http://127.0.0.1:$PORT"
export MISHOP_LINK_TEST_SESSION=$(node --input-type=module -e 'import{encode}from"next-auth/jwt";console.log(await encode({token:{sub:"1",sessionVersion:1},secret:process.env.AUTH_SECRET,salt:"authjs.session-token",maxAge:1800}))')
node_modules/.bin/next dev --hostname 127.0.0.1 --port "$PORT" >"$WORK/server.log" 2>&1 & PID=$!
for i in $(seq 1 90); do if curl -fsS "$AUTH_URL/api/auth/providers" >/dev/null 2>&1; then break; fi; if ! kill -0 "$PID" 2>/dev/null; then tail -20 "$WORK/server.log"; exit 1; fi; sleep 1; done
node tests/scripts/test-social-link-browser.mjs || { tail -30 "$WORK/server.log" | sed -E 's#mysql://[^ ]+#<redacted>#g'; exit 1; }
