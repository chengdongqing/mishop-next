ALTER TABLE admin_readers
 ADD COLUMN can_create_product BOOLEAN NOT NULL DEFAULT FALSE,
 ADD COLUMN can_manage_taxonomy BOOLEAN NOT NULL DEFAULT FALSE,
 ADD COLUMN can_ship_orders BOOLEAN NOT NULL DEFAULT FALSE,
 ADD COLUMN can_close_orders BOOLEAN NOT NULL DEFAULT FALSE,
 ADD COLUMN can_review_returns BOOLEAN NOT NULL DEFAULT FALSE,
 ADD COLUMN can_receive_returns BOOLEAN NOT NULL DEFAULT FALSE,
 ADD COLUMN can_revoke_sessions BOOLEAN NOT NULL DEFAULT FALSE,
 ADD COLUMN can_read_behavior BOOLEAN NOT NULL DEFAULT FALSE,
 ADD COLUMN can_manage_videos BOOLEAN NOT NULL DEFAULT FALSE;
START TRANSACTION;
UPDATE admin_readers SET can_create_product=can_edit_catalog,
can_manage_taxonomy=can_edit_catalog,
can_ship_orders=can_fulfill_orders,
can_close_orders=can_fulfill_orders,
can_review_returns=can_fulfill_orders,
can_receive_returns=can_fulfill_orders,
can_revoke_sessions=can_manage_customers,
can_read_behavior=can_manage_customers,
can_manage_videos=can_manage_content;
UPDATE admin_roles SET revision=revision+1, grants_data=JSON_SET(grants_data,
'$.canCreateProduct',JSON_EXTRACT(grants_data,'$.canEditCatalog'),
'$.canManageTaxonomy',JSON_EXTRACT(grants_data,'$.canEditCatalog'),
'$.canShipOrders',JSON_EXTRACT(grants_data,'$.canFulfillOrders'),
'$.canCloseOrders',JSON_EXTRACT(grants_data,'$.canFulfillOrders'),
'$.canReviewReturns',JSON_EXTRACT(grants_data,'$.canFulfillOrders'),
'$.canReceiveReturns',JSON_EXTRACT(grants_data,'$.canFulfillOrders'),
'$.canRevokeSessions',JSON_EXTRACT(grants_data,'$.canManageCustomers'),
'$.canReadBehavior',JSON_EXTRACT(grants_data,'$.canManageCustomers'),
'$.canManageVideos',JSON_EXTRACT(grants_data,'$.canManageContent'));
COMMIT;
