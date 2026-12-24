-- 动态展示以数据配置绑定现有模板，保留原来的静态图片。
ALTER TABLE products
  ADD COLUMN detail_mode ENUM('static','dynamic') NOT NULL DEFAULT 'static',
  ADD COLUMN detail_template VARCHAR(80) NULL;
UPDATE products SET detail_mode='dynamic', detail_template='legacy-ultra'
WHERE slug='xiaomi-15-ultra';
