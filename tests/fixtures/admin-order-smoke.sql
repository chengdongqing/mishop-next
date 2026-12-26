-- For a disposable test database only. Never run on a merchant database.
-- Requires the existing synthetic test admin user #1 and no order tables.
-- The isolated Next fixture must enable the line-key/snapshot schema (migration 024).
CREATE TABLE orders (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_number VARCHAR(100) NOT NULL UNIQUE,
  user_id INT NOT NULL,
  products_count INT NOT NULL,
  products_amount DECIMAL(19,2) NOT NULL,
  shipping_fee DECIMAL(19,2) NOT NULL,
  discount_amount DECIMAL(19,2) NOT NULL,
  payable_amount DECIMAL(19,2) NOT NULL,
  recipient_name VARCHAR(255) NOT NULL,
  recipient_phone VARCHAR(50) NOT NULL,
  recipient_address VARCHAR(500) NOT NULL,
  payment_method ENUM('wechat_pay','alipay','mi_pay'),
  payment_time TIMESTAMP NULL,
  payment_order_number VARCHAR(255),
  express_company VARCHAR(255),
  express_number VARCHAR(255),
  is_reviewed BOOLEAN NOT NULL DEFAULT FALSE,
  status ENUM('pending_payment','pending_packing','pending_shipping','pending_delivery','completed','canceled') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE order_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  product_id INT NOT NULL,
  product_name VARCHAR(100) NOT NULL,
  product_slug VARCHAR(100),
  sku_id INT NOT NULL,
  line_key VARCHAR(64) NOT NULL DEFAULT '',
  customization JSON NULL,
  sku_name VARCHAR(255) NOT NULL,
  sku_attributes JSON NULL,
  picture_url VARCHAR(500) NOT NULL,
  price DECIMAL(19,2) NOT NULL,
  quantity INT NOT NULL,
  subtotal DECIMAL(19,2) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(order_id,sku_id,line_key)
);
CREATE TABLE order_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL UNIQUE,
  user_id INT NOT NULL,
  payment_at TIMESTAMP NULL,
  packing_at TIMESTAMP NULL,
  shipped_at TIMESTAMP NULL,
  completed_at TIMESTAMP NULL,
  canceled_at TIMESTAMP NULL,
  refunded_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE order_fulfillment_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  actor_id INT NOT NULL,
  previous_status VARCHAR(32) NOT NULL,
  next_status VARCHAR(32) NOT NULL,
  express_company VARCHAR(255),
  express_number VARCHAR(255),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE after_sale_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  user_id INT NOT NULL,
  kind ENUM('refund','return_refund') NOT NULL,
  state ENUM('requested','return_required','return_sent','refund_pending','rejected','withdrawn') NOT NULL,
  reason VARCHAR(500) NOT NULL,
  amount DECIMAL(19,2) NOT NULL,
  response VARCHAR(500),
  express_company VARCHAR(100),
  express_number VARCHAR(100),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE after_sale_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  request_id INT NOT NULL,
  actor_id INT NOT NULL,
  actor_type ENUM('customer','admin') NOT NULL,
  previous VARCHAR(32),
  next VARCHAR(32) NOT NULL,
  note VARCHAR(500),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO orders(id,order_number,user_id,products_count,products_amount,shipping_fee,discount_amount,payable_amount,recipient_name,recipient_phone,recipient_address,payment_method,payment_time,status)
VALUES
(7001,'SMOKE-ORDER-7001',1,1,25,5,0,30,'Synthetic recipient','13800000001','Fixture Street 8, Suite 12','mi_pay',CURRENT_TIMESTAMP,'pending_shipping'),
(7002,'SMOKE-ORDER-7002',1,0,20,5,0,25,'Incomplete recipient','13800000002','','mi_pay',CURRENT_TIMESTAMP,'pending_shipping'),
(7003,'SMOKE-ORDER-7003',1,0,25,5,0,30,'Synthetic recipient','13800000001','Fixture Street 8, Suite 12','mi_pay',CURRENT_TIMESTAMP,'completed'),
(7004,'SMOKE-ORDER-7004',1,0,25,5,0,30,'Synthetic recipient','13800000001','Fixture Street 8, Suite 12','mi_pay',CURRENT_TIMESTAMP,'pending_shipping');
INSERT INTO order_items(order_id,product_id,product_name,sku_id,sku_name,picture_url,price,quantity,subtotal)
VALUES (7001,1,'Synthetic product',1,'Synthetic SKU','',25,1,25);
INSERT INTO order_events(order_id,user_id,payment_at,packing_at)
VALUES (7001,1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),(7002,1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),(7003,1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),(7004,1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO after_sale_requests(order_id,user_id,kind,state,reason,amount)
VALUES(7004,1,'refund','requested','Synthetic request',30),(7003,1,'return_refund','rejected','Synthetic historical request',30);
-- Keep existing role semantics; expand only the synthetic test admin grant.
UPDATE admin_readers SET can_read_orders=1,can_fulfill_orders=1,can_ship_orders=1,can_review_returns=1,can_receive_returns=1 WHERE user_id=1;
