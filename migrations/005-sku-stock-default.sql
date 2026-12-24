-- 只调整后续插入遗漏库存时的默认值，不回写现有库存。
ALTER TABLE product_skus ALTER COLUMN stocks SET DEFAULT 0;
