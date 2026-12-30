#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
source tests/scripts/legacy-migration-fixture.sh
TAG=mishop-recommend-fixture-$$
PW=$(openssl rand -hex 12)
REPORT=$(mktemp /tmp/mishop-recommend-report.XXXXXX)
cleanup(){ docker rm -f "$TAG" >/dev/null 2>&1 || true; rm -f "$REPORT"; }
trap cleanup EXIT
docker run --pull never --rm -d --name "$TAG" --memory=1g --cpus=1 --tmpfs /var/lib/mysql:rw,size=600m -e MYSQL_ROOT_PASSWORD="$PW" -e MYSQL_ROOT_HOST=% -e MYSQL_DATABASE=mishop_recommend_fixture -p 127.0.0.1::3306 mysql:latest >/dev/null
for i in $(seq 1 90); do
 if docker exec -e MYSQL_PWD="$PW" "$TAG" mysql -h127.0.0.1 -uroot -e 'SELECT 1' >/dev/null 2>&1; then break; fi
 sleep 1
done
PORT=$(docker port "$TAG" 3306/tcp | sed 's/.*://')
export RECOMMEND_REPORT_FILE="$REPORT"
export TEST_RECOMMEND_DATABASE_URL="mysql://root:$PW@127.0.0.1:$PORT/mishop_recommend_fixture"
MYSQL=(docker exec -e MYSQL_PWD="$PW" -i "$TAG" mysql -uroot mishop_recommend_fixture)
migrations=$(git ls-tree --name-only "$legacy_schema_revision:migrations")
while IFS= read -r migration; do
  [[ "$migration" == 041-* ]] && break
  legacy_migration "$migration" | "${MYSQL[@]}"
done <<< "$migrations"
"${MYSQL[@]}" <<'SQL'
ALTER TABLE products ADD COLUMN translations JSON NULL;
ALTER TABLE product_skus ADD COLUMN translations JSON NULL, ADD COLUMN deleted_at DATETIME(3) NULL;
SET SESSION cte_max_recursion_depth=10000;
INSERT INTO product_categories(id,parent_id,name,sort_no) VALUES (1,0,'Phones',1),(2,1,'Phone accessories',2),(3,0,'TVs',3),(4,0,'Audio',4),(5,0,'Home',5),(6,0,'Wearables',6);
INSERT INTO products(id,category_id,name,picture_url,price,enabled,sales)
WITH RECURSIVE n AS (SELECT 1 AS i UNION ALL SELECT i+1 FROM n WHERE i<6000)
SELECT i,MOD(i,6)+1,CONCAT('Fixture product ',i),'/fixture.png',10,MOD(i,7)>0,MOD(i,200) FROM n;
INSERT INTO product_skus(product_id,name,picture_url,price,gallery,attributes,stocks)
SELECT id,CONCAT('SKU ',n),'/fixture.png',10+n,JSON_ARRAY(),JSON_ARRAY(),MOD(id+n,12)
FROM products CROSS JOIN (SELECT 1 n UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4) sku_numbers;
INSERT INTO products(id,category_id,name,picture_url,price,enabled,sales,launch_status,launch_starts_at)
VALUES (10000,1,'Seed phone','/fixture.png',10,1,0,NULL,NULL),
(10001,4,'Paired speaker','/fixture.png',9,1,0,NULL,NULL),
(10002,2,'Case','/fixture.png',10,1,0,NULL,NULL),
(10003,2,'Simulated pairing','/fixture.png',10,1,0,NULL,NULL),
(10004,2,'Refund pairing','/fixture.png',10,1,0,NULL,NULL),
(10005,1,'Sold out','/fixture.png',10,1,9999,NULL,NULL),
(10006,1,'Disabled','/fixture.png',10,0,9999,NULL,NULL),
(10007,1,'Future launch','/fixture.png',10,1,9999,'scheduled',UTC_TIMESTAMP(3)+INTERVAL 1 DAY),
(10008,1,'Paused launch','/fixture.png',10,1,9999,'paused',UTC_TIMESTAMP(3)-INTERVAL 1 DAY);
INSERT INTO product_skus(product_id,name,picture_url,price,gallery,attributes,stocks)
SELECT id,'Cheap','/fixture.png',9,JSON_ARRAY(),JSON_ARRAY(),IF(id=10005,0,2) FROM products WHERE id>=10000;
INSERT INTO product_skus(product_id,name,picture_url,price,gallery,attributes,stocks)
VALUES(10001,'Expensive','/fixture.png',20,JSON_ARRAY(),JSON_ARRAY(),50);
UPDATE products SET translations=JSON_OBJECT('en',JSON_OBJECT('name','Localized speaker')) WHERE id=10001;
UPDATE product_skus SET translations=JSON_OBJECT('en',JSON_OBJECT('name','Localized cheap')) WHERE product_id=10001 AND name='Cheap';
INSERT INTO orders(id,order_number,user_id,products_count,products_amount,shipping_fee,discount_amount,payable_amount,recipient_name,recipient_phone,recipient_address,payment_time,status)
VALUES (10001,'fixture1',1,2,20,0,0,20,'A','0','Synthetic',UTC_TIMESTAMP(),'completed'),
(10002,'fixture2',2,2,20,0,0,20,'A','0','Synthetic',UTC_TIMESTAMP(),'pending_packing'),
(10003,'fixture3',3,2,20,0,0,20,'A','0','Synthetic',UTC_TIMESTAMP(),'completed'),
(10004,'fixture4',1,2,20,0,0,20,'A','0','Synthetic',UTC_TIMESTAMP(),'completed'),
(10005,'fixture5',2,2,20,0,0,20,'A','0','Synthetic',UTC_TIMESTAMP(),'completed'),
(10006,'fixture6',1,2,20,0,0,20,'A','0','Synthetic',UTC_TIMESTAMP(),'completed'),
(10007,'fixture7',4,2,20,0,0,20,'A','0','Synthetic',UTC_TIMESTAMP(),'completed'),
(10008,'fixture8',5,2,20,0,0,20,'A','0','Synthetic',UTC_TIMESTAMP(),'completed'),
(10009,'fixture9',6,2,20,0,0,20,'A','0','Synthetic',UTC_TIMESTAMP(),'completed'),
(10010,'fixture10',7,2,20,0,0,20,'A','0','Synthetic',UTC_TIMESTAMP(),'refunded'),
(10011,'fixture11',8,2,20,0,0,20,'A','0','Synthetic',UTC_TIMESTAMP(),'canceled'),
(10012,'fixture12',9,2,20,0,0,20,'A','0','Synthetic',UTC_TIMESTAMP(),'refunded');
INSERT INTO order_items(order_id,product_id,product_name,sku_id,sku_name,picture_url,price,quantity,subtotal)
SELECT o.id,p.id,p.name,MIN(s.id),'A','/fixture.png',10,1,10 FROM orders o JOIN products p ON p.id IN (10000,CASE WHEN o.id<=10003 THEN 10001 WHEN o.id<=10006 THEN 10002 WHEN o.id<=10009 THEN 10003 ELSE 10004 END) JOIN product_skus s ON s.product_id=p.id GROUP BY o.id,p.id,p.name;
INSERT INTO payment_attempts(order_id,provider,merchant_trade_no,amount_minor,currency,state,expires_at)
SELECT id,'alipay',CONCAT('sim',id),2000,'CNY','simulated',UTC_TIMESTAMP()+INTERVAL 1 DAY FROM orders WHERE id BETWEEN 10007 AND 10009;
INSERT INTO product_reviews(product_id,order_id,user_id,rating,visible,content) VALUES(10001,1,1,5,1,'Synthetic'),(10001,1,1,5,0,'Hidden'),(10001,1,1,2,1,'Low rating');
INSERT INTO orders(id,order_number,user_id,products_count,products_amount,shipping_fee,discount_amount,payable_amount,recipient_name,recipient_phone,recipient_address,payment_time,status)
WITH RECURSIVE n AS (SELECT 1 AS i UNION ALL SELECT i+1 FROM n WHERE i<2300)
SELECT i,CONCAT('filler',i),i+1000,1,10,0,0,10,'Synthetic','0','Synthetic',UTC_TIMESTAMP(),'completed' FROM n;
INSERT INTO order_items(order_id,product_id,product_name,sku_id,sku_name,picture_url,price,quantity,subtotal)
SELECT o.id,p.id,p.name,MIN(s.id),'A','/fixture.png',10,1,10 FROM orders o JOIN products p ON p.id=MOD(o.id,6000)+1 JOIN product_skus s ON s.product_id=p.id WHERE o.id<10000 GROUP BY o.id,p.id,p.name;
SET SESSION cte_max_recursion_depth=40000;
INSERT INTO product_reviews(product_id,order_id,user_id,rating,visible,content)
WITH RECURSIVE n AS (SELECT 1 AS i UNION ALL SELECT i+1 FROM n WHERE i<30000)
SELECT MOD(i,6000)+1,i,i+1000,MOD(i,4)+2,1,'Synthetic' FROM n;
ANALYZE TABLE products,product_skus,product_categories,order_items,orders,product_reviews;
SQL
./node_modules/.bin/vp test --run --maxWorkers=1 src/modules/products/recommendation/model.test.ts src/modules/products/recommendation/integration.test.ts
cat "$REPORT"
