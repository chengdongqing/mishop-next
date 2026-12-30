#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
SRC="$PWD"
TMP="$(mktemp -d /tmp/mishop-account-ui.XXXXXX)"
APP="$TMP/app"
DB="mishop-account-layout-$$"
PW="$(openssl rand -hex 12)"
PID=""
cleanup(){ if [ -n "$PID" ]; then kill "$PID" 2>/dev/null || true; wait "$PID" 2>/dev/null || true; fi; docker rm -f "$DB" >/dev/null 2>&1||true; rm -rf "$TMP"; }
trap cleanup EXIT
docker run --pull never --rm -d --name "$DB" --memory=1g --cpus=1.5 --tmpfs /var/lib/mysql:rw,size=600m -e MYSQL_ROOT_PASSWORD="$PW" -e MYSQL_ROOT_HOST=% -e MYSQL_DATABASE=mishop_test -p 127.0.0.1::3306 mysql:latest >/dev/null
for i in $(seq 1 90);do if docker exec -e MYSQL_PWD="$PW" "$DB" mysql -uroot -e 'SELECT 1' >/dev/null 2>&1;then break;fi;sleep 1;done
docker exec -e MYSQL_PWD="$PW" -i "$DB" mysql -uroot mishop_test <<'SQL'
CREATE TABLE users(id INT PRIMARY KEY,phone VARCHAR(11) NULL,email VARCHAR(254) NULL,email_verified_at TIMESTAMP NULL,name VARCHAR(255),avatar_url VARCHAR(255),gender VARCHAR(10),analytics_opt_in BOOLEAN NOT NULL DEFAULT FALSE,enabled BOOLEAN NOT NULL DEFAULT TRUE,session_version INT NOT NULL DEFAULT 1);
INSERT INTO users VALUES(1,NULL,'fixture@example.invalid',NOW(),'Fixture',NULL,NULL,FALSE,TRUE,1);
CREATE TABLE oauth_accounts(provider VARCHAR(32),provider_account_id VARCHAR(128),user_id INT);
INSERT INTO oauth_accounts VALUES('github','fixture',1);
SQL
mkdir "$APP"
rsync -a --exclude=node_modules --exclude=.next --exclude=.git --exclude=.idea --exclude='.env*' --exclude='/public/uploads/' --exclude='/public/pod-plugin-assets/' --exclude='/.mishop-import-snapshots.json' "$SRC/" "$APP/"
cp -cR "$SRC/node_modules" "$APP/node_modules"
cd "$APP"
DBPORT="$(docker port "$DB" 3306/tcp | sed 's/.*://')"
export DATABASE_URL="mysql://root:$PW@127.0.0.1:$DBPORT/mishop_test" REDIS_URL="redis://127.0.0.1:9"
export PORT="$(node -e 'let s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')"
export AUTH_URL="http://127.0.0.1:$PORT" MISHOP_ACCOUNT_TEST_ORIGIN="http://127.0.0.1:$PORT"
export AUTH_SECRET="$(openssl rand -hex 32)" AUTH_TRUST_HOST=true NEXT_TELEMETRY_DISABLED=1
export AUTH_GITHUB_ID="" AUTH_GITHUB_SECRET="" AUTH_GOOGLE_ID="" AUTH_GOOGLE_SECRET="" AUTH_WECHAT_ID="" AUTH_WECHAT_SECRET="" AUTH_WECHAT_ORIGIN="" AUTH_ALIPAY_ID="" AUTH_ALIPAY_PRIVATE_KEY="" AUTH_ALIPAY_PUBLIC_KEY="" AUTH_ALIPAY_ORIGIN="" SMTP_HOST=""
export MISHOP_ACCOUNT_TEST_COOKIE="$(node --input-type=module -e 'import {encode} from "next-auth/jwt";console.log(await encode({token:{sub:"1",sessionVersion:1},secret:process.env.AUTH_SECRET,salt:"authjs.session-token",maxAge:600}))')"
node_modules/.bin/next dev --hostname 127.0.0.1 --port "$PORT" >"$TMP/server.log" 2>&1 &
PID=$!
for i in $(seq 1 60);do if curl -fsS "$AUTH_URL/api/auth/providers" >/dev/null 2>&1;then break;fi;if ! kill -0 "$PID" 2>/dev/null;then tail -50 "$TMP/server.log";exit 1;fi;sleep 1;done
if ! node tests/scripts/test-account-layout-browser.mjs;then tail -50 "$TMP/server.log";exit 1;fi
