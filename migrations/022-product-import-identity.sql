-- Replace legacy purchase URLs with provider-prefixed IDs; keep other legacy values unchanged.
UPDATE products
SET import_source = CONCAT('mi:', SUBSTRING_INDEX(import_source, '=', -1))
WHERE import_source REGEXP '^https://www[.]mi[.]com/shop/buy/detail[?]product_id=[1-9][0-9]{0,15}$';
