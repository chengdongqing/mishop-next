#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
TAG=mishop-init-fixture-$$
PW=$(openssl rand -hex 12)
KEEP=0
cleanup(){ if [ "$KEEP" = 0 ]; then docker rm -f "$TAG" >/dev/null 2>&1 || true; fi; }
trap cleanup EXIT
docker run --pull never --rm -d --name "$TAG" --memory=1g --cpus=1 --tmpfs /var/lib/mysql:rw,size=600m -e MYSQL_ROOT_PASSWORD="$PW" -e MYSQL_ROOT_HOST=% -p 127.0.0.1::3306 mysql:latest >/dev/null
for i in $(seq 1 90); do
  if docker exec -e MYSQL_PWD="$PW" "$TAG" mysql -uroot -e 'SELECT 1' >/dev/null 2>&1; then break; fi
  sleep 1
done
PORT=$(docker port "$TAG" 3306/tcp | sed 's/.*://')
export DATABASE_URL="mysql://root:$PW@127.0.0.1:$PORT/mishop_init_fixture"
export NODE_ENV=development MISHOP_SEED_ADMIN_EMAIL=owner@example.invalid MISHOP_SEED_ADMIN_PASSWORD=FixturePwd12345 MISHOP_SEED_DEMO_DATA=true
export MISHOP_PAYMENT_ENABLED=false MISHOP_WECHAT_PAY_ENABLED=false MISHOP_ALIPAY_ENABLED=false
VP=./node_modules/.bin/vp
"$VP" run db:init
MYSQL=(docker exec -e MYSQL_PWD="$PW" "$TAG" mysql -uroot -N mishop_init_fixture)
# Verify all migrations and representative business schema, including the owner.
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()')" = 71
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM products')" -gt 0
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM product_skus WHERE stocks>0')" -gt 0
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM admin_roles')" -gt 0
test "$("${MYSQL[@]}" -e 'SELECT can_manage_administrators FROM admin_readers WHERE user_id=1')" = 1
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM admin_readers WHERE user_id=1 AND can_manage_legal AND can_manage_launches AND can_manage_flash_sales AND can_manage_appearance AND can_read_diagnostics')" = 1
test "$("${MYSQL[@]}" -e "SELECT COUNT(*) FROM admin_roles WHERE JSON_EXTRACT(grants_data,'$.canManageAppearance') = TRUE OR JSON_EXTRACT(grants_data,'$.canReadDiagnostics') = TRUE")" = 0
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM users WHERE id=1 AND email_verified_at IS NOT NULL AND LENGTH(password)>50')" = 1
test "$("${MYSQL[@]}" -e "SELECT COUNT(*) FROM payment_attempts WHERE state='simulated' AND merchant_trade_no LIKE 'SIMULATED-DEMO-%' AND verified_at IS NULL AND provider_transaction_id IS NULL")" = 5
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM payment_attempts')" = 5
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM payment_notifications')" = 0
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM payment_refunds')" = 0
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM native_print_jobs')" = 0
test "$("${MYSQL[@]}" -e "SELECT COUNT(*) FROM orders WHERE order_number LIKE 'DEMO-%' AND buyer_hidden_at IS NULL")" = 7
test "$("${MYSQL[@]}" -e "SELECT COUNT(*) FROM order_items WHERE order_id BETWEEN 910001 AND 910007")" = 7
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM cart_items WHERE user_id=1')" = 1
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM favorite_products WHERE user_id=1')" = 1
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM shipping_addresses WHERE user_id=1')" = 1
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM product_reviews WHERE order_id=910002')" = 1
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM order_reviews WHERE order_id=910002')" = 1
test "$("${MYSQL[@]}" -e "SELECT COUNT(*) FROM after_sale_requests WHERE order_id=910006 AND state='requested'")" = 1
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM flash_sale_sessions WHERE id=910001 AND enabled=TRUE AND starts_at<UTC_TIMESTAMP() AND ends_at>UTC_TIMESTAMP()')" = 1
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM flash_sale_items WHERE sku_id=910003 AND reserved=0')" = 1
test "$("${MYSQL[@]}" -e "SELECT COUNT(*) FROM products WHERE id=910004 AND launch_status='scheduled' AND launch_starts_at>UTC_TIMESTAMP()")" = 1
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM oauth_accounts')" = 0
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM customization_records')" = 21
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM product_customization_configs WHERE product_id=910002 AND published_revision IS NULL')" = 1
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM product_customization_designs WHERE product_id=910002 AND artwork_id=2')" = 1
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM product_customization_presentation WHERE product_id=910002 AND published IS NULL')" = 1
test "$("${MYSQL[@]}" -e 'SELECT next_id FROM customization_meta')" = 23
test "$("${MYSQL[@]}" -e "SELECT COUNT(*) FROM customization_media WHERE mime='image/png' AND OCTET_LENGTH(bytes)>0")" = 1
test "$("${MYSQL[@]}" -e 'SELECT completed FROM mishop_local_initialization')" = 1
"${MYSQL[@]}" -e 'UPDATE products SET sales=73 WHERE id=1;'
MISHOP_SEED_ADMIN_PASSWORD= MISHOP_SEED_DEMO_DATA=false "$VP" run db:init
test "$("${MYSQL[@]}" -e 'SELECT COUNT(*) FROM orders')" = 7
test "$("${MYSQL[@]}" -e 'SELECT sales FROM products WHERE id=1')" = 73
"${MYSQL[@]}" -e 'CREATE DATABASE existing_fixture; CREATE TABLE existing_fixture.keepme(id INT PRIMARY KEY); INSERT INTO existing_fixture.keepme VALUES(42);'
if DATABASE_URL="mysql://root:$PW@127.0.0.1:$PORT/existing_fixture" "$VP" run db:init; then
  echo 'FAILURE: initializer accepted a nonempty DB' >&2; exit 1
fi
test "$("${MYSQL[@]}" -e 'SELECT id FROM existing_fixture.keepme')" = 42
echo 'Fresh absent database initialization + synthetic fixtures + idempotent repeat + existing database refusal: PASS'
# An explicit handoff keeps only this disposable database for a later isolated
# browser check. Credentials are stored in a private temporary file, never logs.
if [ "${MISHOP_INIT_FIXTURE_KEEP:-0}" = 1 ]; then
  HANDOFF=$(mktemp /tmp/mishop-init-handoff.XXXXXX)
  chmod 600 "$HANDOFF"
  printf 'export DATABASE_URL=%q\nexport MISHOP_SEED_ADMIN_EMAIL=%q\nexport MISHOP_SEED_ADMIN_PASSWORD=%q\nexport MISHOP_INIT_CONTAINER=%q\n' "$DATABASE_URL" "$MISHOP_SEED_ADMIN_EMAIL" "$MISHOP_SEED_ADMIN_PASSWORD" "$TAG" > "$HANDOFF"
  KEEP=1
  echo "Disposable fixture handoff: $HANDOFF"
fi
# Production only accepts an explicit command and an empty pre-created schema.
"${MYSQL[@]}" -e "CREATE DATABASE production_fixture CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
PROD_URL="mysql://root:$PW@127.0.0.1:$PORT/production_fixture"
prod_mysql=(docker exec -e MYSQL_PWD="$PW" "$TAG" mysql -uroot -N production_fixture)
if DATABASE_URL="$PROD_URL" NODE_ENV=production MISHOP_SEED_DEMO_DATA=false "$VP" run db:init; then
  echo "FAILURE: implicit production initialization accepted" >&2; exit 1
fi
if DATABASE_URL="$PROD_URL" NODE_ENV=production MISHOP_SEED_DEMO_DATA=true "$VP" run db:init --production; then
  echo "FAILURE: production demo initialization accepted" >&2; exit 1
fi
DATABASE_URL="$PROD_URL" NODE_ENV=production MISHOP_SEED_DEMO_DATA=false "$VP" run db:init --production
test "$("${prod_mysql[@]}" -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()")" = 71
for table in products product_skus orders banners videos layout_hero_categories layout_bricks layout_quick_links; do
  test "$("${prod_mysql[@]}" -e "SELECT COUNT(*) FROM $table")" = 0
done
test "$("${prod_mysql[@]}" -e "SELECT COUNT(*) FROM legal_documents")" = 12
for table in product_categories product_labels layout_header_navs; do
  test "$("${prod_mysql[@]}" -e "SELECT COUNT(*) FROM $table")" -gt 0
  test "$("${prod_mysql[@]}" -e "SELECT COUNT(*) FROM $table WHERE translations IS NULL OR JSON_LENGTH(translations) <> 3")" = 0
done
test "$("${prod_mysql[@]}" -e "SELECT COUNT(*) FROM admin_readers WHERE user_id=1 AND can_manage_administrators")" = 1
DATABASE_URL="$PROD_URL" NODE_ENV=production MISHOP_SEED_ADMIN_PASSWORD= MISHOP_SEED_DEMO_DATA=false "$VP" run db:init --production
"${prod_mysql[@]}" -e "ALTER TABLE product_skus DROP INDEX product_skus_product_active_idx"
if DATABASE_URL="$PROD_URL" NODE_ENV=production MISHOP_SEED_DEMO_DATA=false "$VP" run db:init --production; then
  echo "FAILURE: incomplete schema accepted" >&2; exit 1
fi
test "$("${prod_mysql[@]}" -e "SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='product_skus' AND index_name='product_skus_product_active_idx'")" = 0
echo "Production empty initialization, idempotence, and schema damage refusal: PASS"
