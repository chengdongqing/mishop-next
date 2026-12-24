ALTER TABLE admin_readers ADD COLUMN can_read_overview BOOLEAN NOT NULL DEFAULT FALSE,
 ADD COLUMN can_read_catalog BOOLEAN NOT NULL DEFAULT FALSE,
 ADD COLUMN can_read_orders BOOLEAN NOT NULL DEFAULT FALSE;
-- 迁移前后台成员均有这三项只读能力，保持其既有能力；新授权默认关闭。
UPDATE admin_readers SET can_read_overview=TRUE,can_read_catalog=TRUE,can_read_orders=TRUE;
