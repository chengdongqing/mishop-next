-- Only for the guarded disposable mishop_test database.
-- Add historical three-level category data without changing taxonomy write rules.
CREATE TABLE IF NOT EXISTS product_categories (
  id INT PRIMARY KEY, name VARCHAR(32) NOT NULL UNIQUE, parent_id INT NOT NULL DEFAULT 0,
  picture_url VARCHAR(200), sort_no INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS product_sku_costs (sku_id BIGINT UNSIGNED PRIMARY KEY, cost_price DECIMAL(10,2));
CREATE TABLE IF NOT EXISTS layout_bricks (id BIGINT UNSIGNED PRIMARY KEY, name VARCHAR(100));
CREATE TABLE IF NOT EXISTS layout_brick_tabs (id BIGINT UNSIGNED PRIMARY KEY, parent_id INT NOT NULL, name VARCHAR(100));
CREATE TABLE IF NOT EXISTS layout_brick_tab_items (id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, parent_id INT NOT NULL, product_id INT NOT NULL);
INSERT INTO product_categories(id,name,parent_id,sort_no) VALUES
  (79001,'SMOKE Parent',0,0),(79002,'SMOKE Child',79001,0),(79003,'SMOKE Leaf',79002,0),(79004,'SMOKE Other',0,1);
INSERT INTO products(id,name,slug,picture_url,description,price,has_multiple_skus,sales,rating,category_id,static_details,detail_mode,enabled,sort_no) VALUES
  (79001,'Category fixture parent product','category-fixture-parent','/pod-demo/mug.svg','Synthetic only',5,0,0,5,79001,JSON_ARRAY(),'static',1,0),
  (79002,'Category fixture child product','category-fixture-child','/pod-demo/mug.svg','Synthetic only',5,0,0,5,79002,JSON_ARRAY(),'static',1,0),
  (79003,'Category fixture leaf product','category-fixture-leaf','/pod-demo/mug.svg','Synthetic only',5,0,0,5,79003,JSON_ARRAY(),'static',1,0),
  (79004,'Category fixture unrelated product','category-fixture-other','/pod-demo/mug.svg','Synthetic only',5,0,0,5,79004,JSON_ARRAY(),'static',1,0);
