#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
SRC="$PWD"
TMP="$(mktemp -d /tmp/mishop-legal-ui.XXXXXX)"
APP="$TMP/app"
DB="mishop-legal-layout-$$"
PW="$(openssl rand -hex 12)"
PID=""
cleanup(){ if [ -n "$PID" ]; then kill "$PID" 2>/dev/null || true; wait "$PID" 2>/dev/null || true; fi; docker rm -f "$DB" >/dev/null 2>&1||true; rm -rf "$TMP"; }
trap cleanup EXIT
docker run --pull never --rm -d --name "$DB" --memory=1g --cpus=1.5 --tmpfs /var/lib/mysql:rw,size=600m -e MYSQL_ROOT_PASSWORD="$PW" -e MYSQL_ROOT_HOST=% -e MYSQL_DATABASE=mishop_test -p 127.0.0.1::3306 mysql:latest >/dev/null
for i in $(seq 1 90);do if docker exec -e MYSQL_PWD="$PW" "$DB" mysql -uroot -e 'SELECT 1' >/dev/null 2>&1;then break;fi;sleep 1;done
docker exec -e MYSQL_PWD="$PW" -i "$DB" mysql -uroot mishop_test <<'SQL'
CREATE TABLE users(id INT PRIMARY KEY,name VARCHAR(255),avatar_url VARCHAR(255),enabled BOOLEAN NOT NULL DEFAULT TRUE,session_version INT NOT NULL DEFAULT 1);
INSERT INTO users VALUES(1,'Legal fixture',NULL,TRUE,1),(2,'Restricted fixture',NULL,TRUE,1);
CREATE TABLE admin_readers(user_id INT PRIMARY KEY,can_read_overview BOOLEAN NOT NULL DEFAULT FALSE,can_read_catalog BOOLEAN NOT NULL DEFAULT FALSE,can_read_orders BOOLEAN NOT NULL DEFAULT FALSE,can_manage_administrators BOOLEAN NOT NULL DEFAULT FALSE,can_manage_reviews BOOLEAN NOT NULL DEFAULT FALSE,can_create_product BOOLEAN NOT NULL DEFAULT FALSE,can_manage_taxonomy BOOLEAN NOT NULL DEFAULT FALSE,can_ship_orders BOOLEAN NOT NULL DEFAULT FALSE,can_close_orders BOOLEAN NOT NULL DEFAULT FALSE,can_review_returns BOOLEAN NOT NULL DEFAULT FALSE,can_receive_returns BOOLEAN NOT NULL DEFAULT FALSE,can_revoke_sessions BOOLEAN NOT NULL DEFAULT FALSE,can_read_behavior BOOLEAN NOT NULL DEFAULT FALSE,can_manage_videos BOOLEAN NOT NULL DEFAULT FALSE,can_manage_content BOOLEAN NOT NULL DEFAULT FALSE,can_manage_customers BOOLEAN NOT NULL DEFAULT FALSE,can_read_customers BOOLEAN NOT NULL DEFAULT FALSE,can_fulfill_orders BOOLEAN NOT NULL DEFAULT FALSE,can_edit_catalog BOOLEAN NOT NULL DEFAULT FALSE,can_publish BOOLEAN NOT NULL DEFAULT FALSE);
INSERT INTO admin_readers(user_id,can_manage_administrators,can_manage_content) VALUES(1,TRUE,TRUE),(2,TRUE,FALSE);

SQL
docker exec -e MYSQL_PWD="$PW" -i "$DB" mysql -uroot mishop_test < migrations/034-legal-documents.sql
docker exec -e MYSQL_PWD="$PW" -i "$DB" mysql -uroot mishop_test -e "CREATE TABLE content_edit_events(id SERIAL PRIMARY KEY,actor_id INT NOT NULL,resource VARCHAR(30) NOT NULL,resource_id INT NOT NULL,before_data JSON,after_data JSON NOT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)"
mkdir "$APP"
rsync -a --exclude=node_modules --exclude=.next --exclude=.git --exclude=.idea --exclude='.env*' --exclude='/public/uploads/' --exclude='/public/pod-plugin-assets/' --exclude='/.mishop-import-snapshots.json' "$SRC/" "$APP/"
cp -cR "$SRC/node_modules" "$APP/node_modules"
cd "$APP"
DBPORT="$(docker port "$DB" 3306/tcp | sed 's/.*://')"
export DATABASE_URL="mysql://root:$PW@127.0.0.1:$DBPORT/mishop_test" REDIS_URL="redis://127.0.0.1:9"
export PORT="$(node -e 'let s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')"
export AUTH_URL="http://127.0.0.1:$PORT" MISHOP_LEGAL_TEST_ORIGIN="http://127.0.0.1:$PORT"
export AUTH_SECRET="$(openssl rand -hex 32)" AUTH_TRUST_HOST=true NEXT_TELEMETRY_DISABLED=1
export AUTH_GITHUB_ID="" AUTH_GITHUB_SECRET="" AUTH_GOOGLE_ID="" AUTH_GOOGLE_SECRET="" AUTH_WECHAT_ID="" AUTH_WECHAT_SECRET="" AUTH_WECHAT_ORIGIN="" AUTH_ALIPAY_ID="" AUTH_ALIPAY_PRIVATE_KEY="" AUTH_ALIPAY_PUBLIC_KEY="" AUTH_ALIPAY_ORIGIN="" SMTP_HOST=""
export MISHOP_LEGAL_TEST_COOKIE="$(node --input-type=module -e 'import {encode} from "next-auth/jwt";console.log(await encode({token:{sub:"1",sessionVersion:1},secret:process.env.AUTH_SECRET,salt:"authjs.session-token",maxAge:600}))')"
export MISHOP_LEGAL_DENIED_COOKIE="$(node --input-type=module -e 'import {encode} from "next-auth/jwt";console.log(await encode({token:{sub:"2",sessionVersion:1},secret:process.env.AUTH_SECRET,salt:"authjs.session-token",maxAge:600}))')"
node_modules/.bin/vpx scripts/seed-legal-documents.ts
node_modules/.bin/next dev --hostname 127.0.0.1 --port "$PORT" >"$TMP/server.log" 2>&1 &
PID=$!
for i in $(seq 1 60);do if curl -fsS "$AUTH_URL/api/auth/providers" >/dev/null 2>&1;then break;fi;if ! kill -0 "$PID" 2>/dev/null;then tail -50 "$TMP/server.log";exit 1;fi;sleep 1;done
if ! node scripts/test-legal-admin-browser.mjs;then tail -50 "$TMP/server.log";exit 1;fi
