#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
SRC="$PWD"
TMP="$(mktemp -d /tmp/mishop-legal-ui.XXXXXX)"
APP="$TMP/app"
DB="mishop-legal-layout-$$"
REDIS="mishop-legal-redis-$$"
PW="$(openssl rand -hex 12)"
PID=""
cleanup(){ if [ -n "$PID" ]; then kill "$PID" 2>/dev/null || true; wait "$PID" 2>/dev/null || true; fi; docker rm -f "$DB" "$REDIS" >/dev/null 2>&1||true; rm -rf "$TMP"; }
trap cleanup EXIT
docker run --pull never --rm -d --name "$DB" --memory=1g --cpus=1.5 --tmpfs /var/lib/mysql:rw,size=600m -e MYSQL_ROOT_PASSWORD="$PW" -e MYSQL_ROOT_HOST=% -e MYSQL_DATABASE=mishop_test -p 127.0.0.1::3306 mysql:latest >/dev/null
for i in $(seq 1 90);do if docker exec -e MYSQL_PWD="$PW" "$DB" mysql -uroot -e 'SELECT 1' >/dev/null 2>&1;then break;fi;sleep 1;done
docker run --pull never --rm -d --name "$REDIS" -p 127.0.0.1::6379 redis:latest >/dev/null
mkdir "$APP"
rsync -a --exclude=node_modules --exclude=.next --exclude=.git --exclude=.idea --exclude='.env*' --exclude='/public/uploads/' --exclude='/public/pod-plugin-assets/' --exclude='/.mishop-import-snapshots.json' "$SRC/" "$APP/"
cp -cR "$SRC/node_modules" "$APP/node_modules"
cd "$APP"
DBPORT="$(docker port "$DB" 3306/tcp | sed 's/.*://')"
REDISPORT="$(docker port "$REDIS" 6379/tcp | sed 's/.*://')"
[[ -n "$DBPORT" && "$DBPORT" != 3306 && -n "$REDISPORT" && "$REDISPORT" != 6379 ]]
export DATABASE_URL="mysql://root:$PW@127.0.0.1:$DBPORT/mishop_test" REDIS_URL="redis://127.0.0.1:$REDISPORT"
export PORT="$(node -e 'let s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')"
export AUTH_URL="http://127.0.0.1:$PORT" MISHOP_LEGAL_TEST_ORIGIN="http://127.0.0.1:$PORT"
export AUTH_SECRET="$(openssl rand -hex 32)" AUTH_TRUST_HOST=true NEXT_TELEMETRY_DISABLED=1
export AUTH_GITHUB_ID="" AUTH_GITHUB_SECRET="" AUTH_GOOGLE_ID="" AUTH_GOOGLE_SECRET="" AUTH_WECHAT_ID="" AUTH_WECHAT_SECRET="" AUTH_WECHAT_ORIGIN="" AUTH_ALIPAY_ID="" AUTH_ALIPAY_PRIVATE_KEY="" AUTH_ALIPAY_PUBLIC_KEY="" AUTH_ALIPAY_ORIGIN="" SMTP_HOST=""
export MISHOP_SEED_ADMIN_EMAIL=legal-fixture@example.invalid
export MISHOP_SEED_ADMIN_PASSWORD=LegalFixtureOnly123 MISHOP_SEED_DEMO_DATA=false
node_modules/.bin/vp run db:init
allowed_sid="$(openssl rand -hex 32)"
denied_sid="$(openssl rand -hex 32)"
docker exec -e MYSQL_PWD="$PW" -i "$DB" mysql -uroot mishop_test <<SQL
INSERT INTO users(id,name) VALUES(2,'Restricted fixture');
INSERT INTO admin_readers(user_id,can_manage_administrators) VALUES(2,TRUE);
INSERT INTO auth_sessions(id,user_id,session_version,login_method,browser_family,os_family,login_at,last_activity_at,expires_at)
VALUES('$allowed_sid',1,1,'password','Chrome','macOS',NOW(),NOW(),NOW()+INTERVAL 30 MINUTE),
      ('$denied_sid',2,1,'password','Chrome','macOS',NOW(),NOW(),NOW()+INTERVAL 30 MINUTE);
SQL
fixture_cookie(){
  node --input-type=module -e '
    import { encode } from "next-auth/jwt";
    const [sub, sid] = process.argv.slice(1);
    console.log(await encode({token:{sub,sid,sessionVersion:1},secret:process.env.AUTH_SECRET,salt:"authjs.session-token",maxAge:1800}));
  ' "$1" "$2"
}
export MISHOP_LEGAL_TEST_COOKIE="$(fixture_cookie 1 "$allowed_sid")"
export MISHOP_LEGAL_DENIED_COOKIE="$(fixture_cookie 2 "$denied_sid")"
node_modules/.bin/vp run build
node_modules/.bin/next start --hostname 127.0.0.1 --port "$PORT" >"$TMP/server.log" 2>&1 &
PID=$!
for i in $(seq 1 60);do if curl -fsS "$AUTH_URL/api/auth/providers" >/dev/null 2>&1;then break;fi;if ! kill -0 "$PID" 2>/dev/null;then tail -50 "$TMP/server.log";exit 1;fi;sleep 1;done
if ! node tests/scripts/test-legal-admin-browser.mjs;then tail -50 "$TMP/server.log";exit 1;fi
