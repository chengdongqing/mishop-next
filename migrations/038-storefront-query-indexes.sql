-- Non-unique, online auxiliary indexes for public catalog reads. No row/constraint changes.
-- Existing databases: inspect SHOW INDEX first; apply once and review if any equivalent
-- indexes already exist. LOCK=NONE prevents silently taking an exclusive table lock.
ALTER TABLE products
  ADD INDEX products_category_enabled_idx (category_id, enabled),
  ADD INDEX products_enabled_sales_idx (enabled, sales, id),
  ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE product_skus
  ADD INDEX product_skus_product_stocks_idx (product_id, stocks),
  ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE product_categories
  ADD INDEX product_categories_parent_sort_idx (parent_id, sort_no),
  ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE product_labels
  ADD INDEX product_labels_category_idx (category_id),
  ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE layout_header_nav_items
  ADD INDEX layout_header_nav_items_parent_idx (parent_id),
  ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE layout_hero_category_items
  ADD INDEX layout_hero_category_items_parent_idx (parent_id),
  ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE layout_brick_tabs
  ADD INDEX layout_brick_tabs_parent_idx (parent_id),
  ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE layout_brick_tab_items
  ADD INDEX layout_brick_tab_items_parent_idx (parent_id),
  ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE banners
  ADD INDEX banners_type_enabled_sort_idx (type, enabled, sort_no),
  ALGORITHM=INPLACE, LOCK=NONE;
