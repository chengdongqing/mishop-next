#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
source tests/scripts/legacy-migration-fixture.sh
TAG=mishop-home-query-fixture-$$
PW=$(openssl rand -hex 12)
cleanup(){ docker rm -f "$TAG" >/dev/null 2>&1 || true; }
trap cleanup EXIT
docker run --pull never --rm -d --name "$TAG" --memory=1g --cpus=1 --tmpfs /var/lib/mysql:rw,size=600m -e MYSQL_ROOT_PASSWORD="$PW" -e MYSQL_ROOT_HOST=% -e MYSQL_DATABASE=mishop_home_query_fixture -p 127.0.0.1::3306 mysql:latest >/dev/null
for i in $(seq 1 90); do
  if docker exec -e MYSQL_PWD="$PW" "$TAG" mysql -uroot -e 'SELECT 1' >/dev/null 2>&1; then break; fi
  sleep 1
done
PORT=$(docker port "$TAG" 3306/tcp | sed 's/.*://')
export TEST_HOME_QUERY_DATABASE_URL="mysql://root:$PW@127.0.0.1:$PORT/mishop_home_query_fixture"
MYSQL=(docker exec -e MYSQL_PWD="$PW" -i "$TAG" mysql -uroot mishop_home_query_fixture)
migrations=$(git ls-tree --name-only "$legacy_schema_revision:migrations")
while IFS= read -r migration; do
  [[ "$migration" == 038-* ]] && break
  legacy_migration "$migration" | "${MYSQL[@]}"
done <<< "$migrations"
# Build an actual catalog fixture; no external seed assets, credentials, or live data.
"${MYSQL[@]}" <<'SQL'
ALTER TABLE product_skus ADD COLUMN deleted_at DATETIME(3) NULL;
SET SESSION cte_max_recursion_depth=10000;
INSERT INTO product_categories(id,parent_id,name,sort_no)
WITH RECURSIVE n AS (SELECT 1 AS i UNION ALL SELECT i+1 FROM n WHERE i<1000)
SELECT i,MOD(i,200),CONCAT('Fixture category ',i),i FROM n;
INSERT INTO products(id,category_id,name,picture_url,price,enabled,sales)
WITH RECURSIVE n AS (SELECT 1 AS i UNION ALL SELECT i+1 FROM n WHERE i<6000)
SELECT i,MOD(i,1000)+1,CONCAT('Fixture product ',i),'/fixture.png',10,MOD(i,7)>0,MOD(i,200) FROM n;
INSERT INTO product_skus(product_id,name,picture_url,price,gallery,attributes,stocks)
SELECT id,CONCAT('SKU ',n),'/fixture.png',10,JSON_ARRAY(),JSON_ARRAY(),MOD(id+n,12)
FROM products CROSS JOIN (SELECT 1 n UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4) sku_numbers;
INSERT INTO products(id,category_id,name,picture_url,price,enabled,sales)
VALUES(10000,1,'Test available','/fixture.png',10,1,1),(10001,1,'Test sold out','/fixture.png',10,1,1),
(10002,1,'Test unconfigured','/fixture.png',10,1,1),(10003,1,'Test disabled','/fixture.png',10,0,1);
INSERT INTO product_skus(product_id,name,picture_url,price,gallery,attributes,stocks)
VALUES(10000,'A','/fixture.png',10,JSON_ARRAY(),JSON_ARRAY(),5),
(10001,'B','/fixture.png',10,JSON_ARRAY(),JSON_ARRAY(),0);
INSERT INTO product_skus(product_id,name,picture_url,price,gallery,attributes,stocks,deleted_at) VALUES (10001,'Deleted','/gone',1,JSON_ARRAY(),JSON_ARRAY(),999,UTC_TIMESTAMP(3)),(10002,'Deleted only','/gone',1,JSON_ARRAY(),JSON_ARRAY(),999,UTC_TIMESTAMP(3));
ANALYZE TABLE products,product_skus,product_categories;
SQL
echo 'Before: catalog sort, SKU related rows, category children'
"${MYSQL[@]}" -e 'EXPLAIN SELECT name FROM products WHERE enabled=1 ORDER BY sales DESC,RAND() LIMIT 10; EXPLAIN SELECT MAX(stocks) FROM product_skus WHERE product_id=10000; EXPLAIN SELECT * FROM product_categories WHERE parent_id=17 ORDER BY sort_no'
legacy_migration 038-storefront-query-indexes.sql | "${MYSQL[@]}"
"${MYSQL[@]}" -e 'ANALYZE TABLE products,product_skus,product_categories'
echo 'After: deterministic indexed sorting, indexed SKU aggregation and category children'
plans=$("${MYSQL[@]}" -e 'EXPLAIN SELECT name FROM products WHERE enabled=1 ORDER BY sales DESC,id DESC LIMIT 100; EXPLAIN SELECT MAX(stocks) FROM product_skus WHERE product_id=10000; EXPLAIN SELECT * FROM product_categories WHERE parent_id=17 ORDER BY sort_no; EXPLAIN SELECT p.id,p.price,p.original_price,p.has_multiple_skus,MAX(s.stocks) FROM products p LEFT JOIN product_skus s ON s.product_id=p.id WHERE p.id IN (10000,10001,10002,10003) AND p.enabled=1 GROUP BY p.id,p.price,p.original_price,p.has_multiple_skus')
printf '%s\n' "$plans"
for index in products_enabled_sales_idx product_skus_product_stocks_idx product_categories_parent_sort_idx; do
  grep -q "$index" <<< "$plans"
done
# Confirm all ten new indexes exist on the actual migrated base schema.
test "$("${MYSQL[@]}" -N -e "SELECT COUNT(DISTINCT INDEX_NAME) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND INDEX_NAME IN ('products_category_enabled_idx','products_enabled_sales_idx','product_skus_product_stocks_idx','product_categories_parent_sort_idx','product_labels_category_idx','layout_header_nav_items_parent_idx','layout_hero_category_items_parent_idx','layout_brick_tabs_parent_idx','layout_brick_tab_items_parent_idx','banners_type_enabled_sort_idx')")" = 10
./node_modules/.bin/vp test --run --maxWorkers=1 src/services/home-query-performance.test.ts
