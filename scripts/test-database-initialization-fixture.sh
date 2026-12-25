#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
TAG=mishop-init-fixture-$$
PW=$(openssl rand -hex 12)
cleanup(){ docker rm -f "$TAG" >/dev/null 2>&1 || true; }
trap cleanup EXIT
docker run --pull never --rm -d --name "$TAG" --memory=1g --cpus=1 --tmpfs /var/lib/mysql:rw,size=600m -e MYSQL_ROOT_PASSWORD="$PW" -e MYSQL_ROOT_HOST=% -e MYSQL_DATABASE=mishop_init_fixture -p 127.0.0.1::3306 mysql:latest >/dev/null
for i in $(seq 1 90); do
  if docker exec -e MYSQL_PWD="$PW" "$TAG" mysql -uroot -e 'SELECT 1' >/dev/null 2>&1; then break; fi
  sleep 1
done
PORT=$(docker port "$TAG" 3306/tcp | sed 's/.*://')
export DATABASE_URL="mysql://root:$PW@127.0.0.1:$PORT/mishop_init_fixture"
export NODE_ENV=development MISHOP_SEED_ADMIN_EMAIL=owner@example.invalid MISHOP_SEED_ADMIN_PASSWORD=FixturePwd12345
VP=./node_modules/.bin/vp
"$VP" run db:init
MYSQL=(docker exec -e MYSQL_PWD="$PW" "$TAG" mysql -uroot -N mishop_init_fixture)
# Verify all migrations and representative business schema, including the owner.
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()')" -ge 58
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM products')" -gt 0
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM product_skus WHERE stocks>0')" -gt 0
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM admin_roles')" -gt 0
test "$("${MYSQL[@]}" -e 'SELECT can_manage_administrators FROM admin_readers WHERE user_id=1')" = 1
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM users WHERE id=1 AND email_verified_at IS NOT NULL AND LENGTH(password)>50')" = 1
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM payment_attempts')" = 0
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM oauth_accounts')" = 0
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM customization_records')" = 0
test "$("${MYSQL[@]}" -e 'SELECT next_id FROM customization_meta')" = 1
test "$("${MYSQL[@]}" -e 'SELECT completed FROM mishop_local_initialization')" = 1
"${MYSQL[@]}" -e 'UPDATE products SET sales=73 WHERE id=1;'
MISHOP_SEED_ADMIN_PASSWORD= "$VP" run db:init
test "$("${MYSQL[@]}" -e 'SELECT sales FROM products WHERE id=1')" = 73
"${MYSQL[@]}" -e 'CREATE DATABASE existing_fixture; CREATE TABLE existing_fixture.keepme(id INT PRIMARY KEY); INSERT INTO existing_fixture.keepme VALUES(42);'
if DATABASE_URL="mysql://root:$PW@127.0.0.1:$PORT/existing_fixture" "$VP" run db:init; then
  echo 'FAILURE: initializer accepted a nonempty DB' >&2; exit 1
fi
test "$("${MYSQL[@]}" -e 'SELECT id FROM existing_fixture.keepme')" = 42
echo 'Fresh database initialization + idempotent repeat + existing database refusal: PASS'
