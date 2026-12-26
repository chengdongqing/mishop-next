-- Read optimization only: covering index for batched public review counts and
-- existing visible/rating product review filters. No row changes.
-- Inspect SHOW INDEX FROM product_reviews before applying once; reject an
-- equivalent existing index. Apply to a backed-up, authorized database.
ALTER TABLE product_reviews
  ADD INDEX product_reviews_product_visible_rating_idx (product_id, visible, rating),
  ALGORITHM=INPLACE, LOCK=NONE;
