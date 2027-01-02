-- Complete schema for initializing an empty development database.
SET @mishop_previous_fk_checks = @@FOREIGN_KEY_CHECKS;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE `admin_permission_events` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `actor_id` int NOT NULL,
  `target_id` int NOT NULL,
  `reason` varchar(240) NOT NULL,
  `before_data` json DEFAULT NULL,
  `after_data` json DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`),
  KEY `admin_permission_target` (`target_id`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `admin_readers` (
  `user_id` int NOT NULL,
  `can_publish` tinyint(1) NOT NULL DEFAULT '0',
  `can_edit_catalog` tinyint(1) NOT NULL DEFAULT '0',
  `can_fulfill_orders` tinyint(1) NOT NULL DEFAULT '0',
  `can_read_customers` tinyint(1) NOT NULL DEFAULT '0',
  `can_manage_customers` tinyint(1) NOT NULL DEFAULT '0',
  `can_manage_content` tinyint(1) NOT NULL DEFAULT '0',
  `can_manage_administrators` tinyint(1) NOT NULL DEFAULT '0',
  `can_manage_reviews` tinyint(1) NOT NULL DEFAULT '0',
  `can_read_overview` tinyint(1) NOT NULL DEFAULT '0',
  `can_read_catalog` tinyint(1) NOT NULL DEFAULT '0',
  `can_read_orders` tinyint(1) NOT NULL DEFAULT '0',
  `can_create_product` tinyint(1) NOT NULL DEFAULT '0',
  `can_manage_taxonomy` tinyint(1) NOT NULL DEFAULT '0',
  `can_ship_orders` tinyint(1) NOT NULL DEFAULT '0',
  `can_close_orders` tinyint(1) NOT NULL DEFAULT '0',
  `can_review_returns` tinyint(1) NOT NULL DEFAULT '0',
  `can_receive_returns` tinyint(1) NOT NULL DEFAULT '0',
  `can_revoke_sessions` tinyint(1) NOT NULL DEFAULT '0',
  `can_read_behavior` tinyint(1) NOT NULL DEFAULT '0',
  `can_manage_videos` tinyint(1) NOT NULL DEFAULT '0',
  `can_manage_legal` tinyint(1) NOT NULL DEFAULT '0',
  `can_manage_launches` tinyint(1) NOT NULL DEFAULT '0',
  `can_manage_flash_sales` tinyint(1) NOT NULL DEFAULT '0',
  `can_manage_appearance` tinyint(1) NOT NULL DEFAULT '0',
  `can_read_diagnostics` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`user_id`),
  CONSTRAINT `admin_reader_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `admin_role_events` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `actor_id` int NOT NULL,
  `role_id` bigint unsigned DEFAULT NULL,
  `target_id` int DEFAULT NULL,
  `before_data` json DEFAULT NULL,
  `after_data` json DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `admin_role_members` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `role_id` bigint unsigned NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`),
  UNIQUE KEY `user_id` (`user_id`,`role_id`),
  KEY `by_role` (`role_id`,`user_id`),
  CONSTRAINT `admin_role_members_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `admin_readers` (`user_id`) ON DELETE CASCADE,
  CONSTRAINT `admin_role_members_ibfk_2` FOREIGN KEY (`role_id`) REFERENCES `admin_roles` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `admin_roles` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(64) NOT NULL,
  `grants_data` json NOT NULL,
  `revision` int NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `after_sale_events` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `request_id` int NOT NULL,
  `actor_id` int NOT NULL,
  `actor_type` enum('customer','admin') NOT NULL,
  `previous` varchar(32) DEFAULT NULL,
  `next` varchar(32) NOT NULL,
  `note` varchar(500) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`),
  KEY `after_sale_events_request` (`request_id`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `after_sale_requests` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `order_id` int NOT NULL,
  `user_id` int NOT NULL,
  `kind` enum('refund','return_refund') NOT NULL,
  `state` enum('requested','return_required','return_sent','refund_pending','rejected','withdrawn','refunded') NOT NULL,
  `reason` varchar(500) NOT NULL,
  `amount` decimal(19,2) NOT NULL,
  `response` varchar(500) DEFAULT NULL,
  `express_company` varchar(100) DEFAULT NULL,
  `express_number` varchar(100) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`),
  KEY `after_sale_order` (`order_id`,`id`),
  KEY `after_sale_state` (`state`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `auth_sessions` (
  `id` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `user_id` int NOT NULL,
  `session_version` int NOT NULL,
  `login_method` varchar(20) NOT NULL,
  `browser_family` varchar(24) NOT NULL,
  `os_family` varchar(24) NOT NULL,
  `login_at` timestamp NOT NULL,
  `last_activity_at` timestamp NOT NULL,
  `expires_at` timestamp NOT NULL,
  PRIMARY KEY (`id`),
  KEY `auth_sessions_expiry` (`expires_at`),
  KEY `auth_sessions_user_version` (`user_id`,`session_version`,`expires_at`),
  CONSTRAINT `auth_sessions_user_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `mobile_refresh_tokens` (
  digest varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  session_id varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  consumed_at timestamp NULL DEFAULT NULL,
  KEY mobile_refresh_session (session_id),
  CONSTRAINT mobile_refresh_session_fk FOREIGN KEY (session_id)
    REFERENCES auth_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `banners` (
  `id` int NOT NULL AUTO_INCREMENT,
  `type` varchar(16) NOT NULL DEFAULT 'hero' COMMENT '类型',
  `src` varchar(200) NOT NULL COMMENT '广告图地址',
  `href` text NOT NULL COMMENT '链接地址',
  `target` varchar(8) NOT NULL DEFAULT '_blank' COMMENT '打开方式',
  `associated_id` int DEFAULT NULL COMMENT '关联的id',
  `sort_no` int NOT NULL DEFAULT '0',
  `enabled` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `banners_type_enabled_sort_idx` (`type`,`enabled`,`sort_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='广告图表';

CREATE TABLE `cart_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL COMMENT '用户id',
  `product_id` int NOT NULL COMMENT '商品id',
  `sku_id` int NOT NULL COMMENT 'sku id',
  `line_key` varchar(64) NOT NULL DEFAULT '',
  `customization` json DEFAULT NULL,
  `quantity` int NOT NULL DEFAULT '1' COMMENT '商品数量',
  `checked` tinyint(1) NOT NULL DEFAULT '1' COMMENT '是否选中',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `attribute_revision` int unsigned NOT NULL DEFAULT '1',
  `flash_item_id` bigint unsigned DEFAULT NULL,
  `flash_unit_price` decimal(10,2) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `cart_items_user_id_sku_id_line_key_unique` (`user_id`,`sku_id`,`line_key`),
  KEY `cart_items_sku_checked_idx` (`sku_id`,`checked`),
  CONSTRAINT `flash_cart_quote_pair` CHECK ((((`flash_item_id` is null) and (`flash_unit_price` is null)) or ((`flash_item_id` is not null) and (`flash_item_id` > 0) and (`flash_unit_price` is not null) and (`flash_unit_price` > 0) and (`line_key` = _utf8mb4''))))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='购物车表';

CREATE TABLE `catalog_edit_events` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `actor_id` int NOT NULL,
  `product_id` int NOT NULL,
  `before_data` json NOT NULL,
  `after_data` json NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`),
  KEY `edit_product` (`product_id`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `catalog_publication_events` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `actor_id` int NOT NULL,
  `product_id` int NOT NULL,
  `previous_enabled` tinyint(1) NOT NULL,
  `enabled` tinyint(1) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`),
  KEY `publication_product` (`product_id`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `content_edit_events` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `actor_id` int NOT NULL,
  `resource` varchar(30) NOT NULL,
  `resource_id` int NOT NULL,
  `before_data` json DEFAULT NULL,
  `after_data` json NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`),
  KEY `content_resource` (`resource`,`resource_id`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `customer_behavior_events` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `event_key` varchar(36) NOT NULL,
  `event_type` varchar(24) NOT NULL,
  `page` varchar(160) DEFAULT NULL,
  `sku_id` int DEFAULT NULL,
  `quantity` int DEFAULT NULL,
  `duration_seconds` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`),
  UNIQUE KEY `user_id` (`user_id`,`event_key`),
  KEY `behavior_user_time` (`user_id`,`created_at`),
  KEY `behavior_retention` (`created_at`),
  CONSTRAINT `customer_behavior_events_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `customer_login_events` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `method` varchar(20) NOT NULL,
  `source_ip` varchar(45) DEFAULT NULL,
  `ip_source` varchar(40) DEFAULT NULL,
  `timezone` varchar(80) DEFAULT NULL,
  `user_agent` varchar(500) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`),
  KEY `customer_login_user` (`user_id`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `customer_status_events` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `actor_id` int NOT NULL,
  `enabled` tinyint(1) NOT NULL,
  `reason` varchar(240) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `action` varchar(24) NOT NULL DEFAULT 'status_change',
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`),
  KEY `customer_status_user` (`user_id`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `customization_buyer_upload_orders` (
  `upload_id` char(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `order_id` int NOT NULL,
  `order_item_id` bigint unsigned NOT NULL,
  PRIMARY KEY (`upload_id`,`order_item_id`),
  KEY `buyer_upload_order` (`order_id`,`order_item_id`),
  CONSTRAINT `buyer_upload_order_media_fk` FOREIGN KEY (`upload_id`) REFERENCES `customization_buyer_uploads` (`upload_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `customization_buyer_uploads` (
  `upload_id` char(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `user_id` int NOT NULL,
  `product_id` int NOT NULL,
  `sku_id` int NOT NULL,
  `design_revision` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `artwork_id` int unsigned NOT NULL,
  `template_id` int unsigned NOT NULL,
  `layer_id` int unsigned NOT NULL,
  `original_mime` varchar(32) NOT NULL,
  `original_sha256` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `original_bytes` longblob NOT NULL,
  `print_sha256` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `print_bytes` longblob NOT NULL,
  `width` int unsigned NOT NULL,
  `height` int unsigned NOT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `expires_at` timestamp(3) NOT NULL,
  PRIMARY KEY (`upload_id`),
  KEY `buyer_upload_owner` (`user_id`,`expires_at`),
  KEY `buyer_upload_expiry` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `customization_effect_preview_orders` (
  `preview_id` char(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `order_id` bigint unsigned NOT NULL,
  `order_item_id` bigint unsigned NOT NULL,
  PRIMARY KEY (`order_item_id`),
  KEY `customization_effect_order` (`order_id`,`order_item_id`),
  KEY `customization_effect_preview_link` (`preview_id`),
  CONSTRAINT `customization_effect_preview_link_fk` FOREIGN KEY (`preview_id`) REFERENCES `customization_effect_previews` (`preview_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `customization_effect_previews` (
  `preview_id` char(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `user_id` int NOT NULL,
  `product_id` int NOT NULL,
  `sku_id` int NOT NULL,
  `line_key` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `design_revision` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `sha256` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `bytes` mediumblob NOT NULL,
  `width` int unsigned NOT NULL,
  `height` int unsigned NOT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`preview_id`),
  UNIQUE KEY `customization_effect_line` (`user_id`,`sku_id`,`line_key`),
  KEY `customization_effect_expiry` (`created_at`),
  CONSTRAINT `customization_effect_previews_chk_1` CHECK ((length(`bytes`) <= 524288)),
  CONSTRAINT `customization_effect_previews_chk_2` CHECK (((`width` between 1 and 1024) and (`height` between 1 and 1024)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `customization_media` (
  `media_key` varchar(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `mime` varchar(128) NOT NULL,
  `bytes` longblob NOT NULL,
  PRIMARY KEY (`media_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `customization_meta` (
  `id` tinyint unsigned NOT NULL,
  `next_id` int unsigned NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `customization_meta_next_id` CHECK ((`next_id` > 0)),
  CONSTRAINT `customization_meta_singleton` CHECK ((`id` = 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `customization_records` (
  `collection` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `id` int unsigned NOT NULL,
  `payload` json NOT NULL,
  PRIMARY KEY (`collection`,`id`),
  CONSTRAINT `customization_record_id` CHECK ((`id` > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `favorite_products` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL COMMENT '用户id',
  `product_id` int NOT NULL COMMENT '商品id',
  `product_name` varchar(100) NOT NULL COMMENT '商品名称',
  `product_slug` varchar(100) DEFAULT NULL COMMENT '商品访问标识',
  `sku_id` int NOT NULL COMMENT 'sku id',
  `sku_name` varchar(255) NOT NULL COMMENT 'sku名称',
  `picture_url` varchar(500) NOT NULL COMMENT '商品图片',
  `price` decimal(19,2) NOT NULL COMMENT '商品单价',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='商品收藏表';

CREATE TABLE `flash_sale_allocations` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `order_id` bigint unsigned NOT NULL,
  `item_id` bigint unsigned NOT NULL,
  `user_id` int NOT NULL,
  `request_key` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `request_digest` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `quantity` int unsigned NOT NULL,
  `activity_title` varchar(120) NOT NULL,
  `sku_id` bigint unsigned NOT NULL,
  `unit_price` decimal(10,2) NOT NULL,
  `ordinary_price` decimal(10,2) NOT NULL,
  `activity_starts_at` datetime(3) NOT NULL,
  `activity_ends_at` datetime(3) NOT NULL,
  `released_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `flash_user_request` (`user_id`,`request_key`),
  UNIQUE KEY `flash_order_item` (`order_id`,`item_id`),
  KEY `flash_user_limit` (`item_id`,`user_id`,`released_at`),
  CONSTRAINT `flash_allocation_item` FOREIGN KEY (`item_id`) REFERENCES `flash_sale_items` (`id`),
  CONSTRAINT `flash_sale_allocations_chk_1` CHECK ((`quantity` > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `flash_sale_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `session_id` bigint unsigned NOT NULL,
  `sku_id` bigint unsigned NOT NULL,
  `price` decimal(10,2) NOT NULL,
  `capacity` int unsigned NOT NULL,
  `reserved` int unsigned NOT NULL DEFAULT '0',
  `per_user_limit` int unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `flash_session_sku` (`session_id`,`sku_id`),
  KEY `flash_sku` (`sku_id`,`session_id`),
  CONSTRAINT `flash_item_session` FOREIGN KEY (`session_id`) REFERENCES `flash_sale_sessions` (`id`),
  CONSTRAINT `flash_sale_items_chk_1` CHECK ((`price` > 0)),
  CONSTRAINT `flash_sale_items_chk_2` CHECK ((`capacity` > 0)),
  CONSTRAINT `flash_sale_items_chk_3` CHECK ((`reserved` <= `capacity`)),
  CONSTRAINT `flash_sale_items_chk_4` CHECK (((`per_user_limit` is null) or (`per_user_limit` > 0)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `flash_sale_sessions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `title` varchar(120) NOT NULL,
  `translations` json DEFAULT NULL,
  `starts_at` datetime(3) NOT NULL,
  `ends_at` datetime(3) NOT NULL,
  `enabled` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  KEY `flash_sale_window` (`enabled`,`starts_at`,`ends_at`),
  CONSTRAINT `flash_sale_sessions_chk_1` CHECK ((`ends_at` > `starts_at`))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `layout_brick_tab_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `parent_id` int NOT NULL,
  `product_id` int NOT NULL COMMENT '商品id',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `layout_brick_tab_items_parent_idx` (`parent_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `layout_brick_tabs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `parent_id` int NOT NULL,
  `name` varchar(100) NOT NULL DEFAULT (_utf8mb4'热门') COMMENT '名称',
  `translations` json DEFAULT NULL,
  `keyword` varchar(100) DEFAULT NULL COMMENT '搜索关键词',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT (now()),
  `sort_no` int NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `layout_brick_tabs_pk` (`name`,`id`),
  KEY `layout_brick_tabs_parent_idx` (`parent_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `layout_bricks` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL COMMENT '名称',
  `translations` json DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  `sort_no` int NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `layout_bricks_pk_2` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='首页商品积木布局数据表';

CREATE TABLE `layout_header_nav_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `parent_id` int NOT NULL,
  `product_id` int NOT NULL COMMENT '商品id',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `layout_header_nav_items_parent_idx` (`parent_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `layout_header_navs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL COMMENT '名称',
  `translations` json DEFAULT NULL,
  `href` varchar(255) DEFAULT NULL COMMENT '链接地址',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  `sort_no` int NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `layout_header_navs_pk_2` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='头部导航数据表';

CREATE TABLE `layout_hero_categories` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL COMMENT '名称',
  `translations` json DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  `sort_no` int NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `home_hero_categories_pk_2` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='首页轮播图左侧类别数据表';

CREATE TABLE `layout_hero_category_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `parent_id` int NOT NULL,
  `type` varchar(16) NOT NULL DEFAULT 'product' COMMENT '类型（product 商品、category 商品类别、label 商品标签）',
  `associated_id` int NOT NULL COMMENT '关联的id（商品id/商品类别id/商品标签id）',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  KEY `layout_hero_category_items_parent_idx` (`parent_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `layout_quick_links` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `title` varchar(60) NOT NULL,
  `translations` json DEFAULT NULL,
  `icon` varchar(255) NOT NULL,
  `href` varchar(2000) NOT NULL,
  `target` enum('_blank','_self') NOT NULL DEFAULT '_blank',
  `sort_no` int NOT NULL DEFAULT '0',
  `enabled` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `legal_documents` (
  `id` int NOT NULL AUTO_INCREMENT,
  `kind` varchar(16) NOT NULL,
  `locale` varchar(8) NOT NULL,
  `markdown` longtext NOT NULL,
  `revision` int NOT NULL DEFAULT '1',
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_by` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `legal_document_identity` (`kind`,`locale`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `native_print_jobs` (
  `event_id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `order_id` bigint unsigned NOT NULL,
  `order_item_id` bigint unsigned NOT NULL,
  `snapshot_digest` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `line_key` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `status` enum('accepted','rendering','outputs_reported','failed') NOT NULL,
  `plan` json DEFAULT NULL,
  `proof` json DEFAULT NULL,
  `failure_code` varchar(64) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`event_id`),
  UNIQUE KEY `native_print_once` (`order_id`,`order_item_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `native_print_outputs` (
  `event_id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `print_area_id` int unsigned NOT NULL,
  `artwork_id` int unsigned NOT NULL,
  `template_id` int unsigned NOT NULL,
  `sha256` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `width_px` int unsigned NOT NULL,
  `height_px` int unsigned NOT NULL,
  `dpi` smallint unsigned NOT NULL,
  `mime` varchar(32) NOT NULL,
  `bytes` longblob NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`event_id`,`print_area_id`),
  CONSTRAINT `native_print_output_job_fk` FOREIGN KEY (`event_id`) REFERENCES `native_print_jobs` (`event_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `oauth_accounts` (
  `provider` varchar(32) NOT NULL,
  `provider_account_id` varchar(128) NOT NULL,
  `user_id` int NOT NULL,
  UNIQUE KEY `oauth_identity` (`provider`,`provider_account_id`),
  UNIQUE KEY `oauth_user_provider` (`user_id`,`provider`),
  CONSTRAINT `oauth_user_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `order_events` (
  `id` int NOT NULL AUTO_INCREMENT,
  `order_id` int NOT NULL COMMENT '订单id',
  `user_id` int NOT NULL COMMENT '用户id',
  `payment_at` timestamp NULL DEFAULT NULL COMMENT '支付时间',
  `packing_at` timestamp NULL DEFAULT NULL COMMENT '打包时间',
  `shipped_at` timestamp NULL DEFAULT NULL COMMENT '发货时间',
  `completed_at` timestamp NULL DEFAULT NULL COMMENT '完成时间',
  `canceled_at` timestamp NULL DEFAULT NULL COMMENT '取消时间',
  `refunded_at` timestamp NULL DEFAULT NULL COMMENT '退款时间',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `order_events_pk` (`order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='订单事件表';

CREATE TABLE `order_fulfillment_events` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `order_id` int NOT NULL,
  `actor_id` int NOT NULL,
  `previous_status` varchar(32) NOT NULL,
  `next_status` varchar(32) NOT NULL,
  `express_company` varchar(255) DEFAULT NULL,
  `express_number` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`),
  KEY `fulfillment_order` (`order_id`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `order_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `order_id` int NOT NULL COMMENT '订单id',
  `product_id` int NOT NULL COMMENT '商品id',
  `product_name` varchar(100) NOT NULL COMMENT '商品名称',
  `product_slug` varchar(100) DEFAULT NULL COMMENT '商品访问标识',
  `sku_id` int NOT NULL COMMENT 'sku id',
  `line_key` varchar(64) NOT NULL DEFAULT '',
  `customization` json DEFAULT NULL,
  `sku_name` varchar(255) NOT NULL COMMENT 'sku名称',
  `sku_attributes` json DEFAULT NULL,
  `picture_url` varchar(500) NOT NULL COMMENT '商品图片',
  `price` decimal(19,2) NOT NULL COMMENT '商品单价',
  `quantity` int NOT NULL COMMENT '商品数量',
  `subtotal` decimal(19,2) NOT NULL COMMENT '价格小计',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `order_items_order_id_sku_id_line_key_unique` (`order_id`,`sku_id`,`line_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='订单明细表';

CREATE TABLE `order_reviews` (
  `id` int NOT NULL AUTO_INCREMENT,
  `order_id` int NOT NULL COMMENT '订单id',
  `user_id` int NOT NULL COMMENT '用户id',
  `packaging_rating` int DEFAULT NULL COMMENT '包装评分',
  `speed_rating` int DEFAULT NULL COMMENT '速度评分',
  `service_rating` int DEFAULT NULL COMMENT '服务评分',
  `content` varchar(200) DEFAULT NULL COMMENT '评价内容',
  `photo_urls` json DEFAULT NULL COMMENT '上传的图片地址',
  `is_anonymous` tinyint(1) DEFAULT NULL COMMENT '是否匿名',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `order_reviews_pk` (`order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='订单评价表';

CREATE TABLE `orders` (
  `id` int NOT NULL AUTO_INCREMENT,
  `order_number` varchar(100) NOT NULL COMMENT '订单号',
  `user_id` int NOT NULL COMMENT '用户id',
  `products_count` int NOT NULL COMMENT '商品总数量',
  `products_amount` decimal(19,2) NOT NULL COMMENT '商品总金额',
  `shipping_fee` decimal(19,2) NOT NULL COMMENT '快递费用',
  `discount_amount` decimal(19,2) NOT NULL COMMENT '折扣金额',
  `payable_amount` decimal(19,2) NOT NULL COMMENT '应付金额',
  `recipient_name` varchar(255) NOT NULL COMMENT '收货人名称',
  `recipient_phone` varchar(50) NOT NULL COMMENT '收货人手机号',
  `recipient_address` varchar(500) NOT NULL COMMENT '收获地址',
  `payment_method` varchar(50) DEFAULT NULL COMMENT '支付方式',
  `payment_time` datetime DEFAULT NULL COMMENT '支付时间',
  `payment_order_number` varchar(255) DEFAULT NULL COMMENT '支付平台的订单号',
  `express_company` varchar(255) DEFAULT NULL COMMENT '快递公司',
  `express_number` varchar(255) DEFAULT NULL COMMENT '快递单号',
  `is_reviewed` tinyint(1) NOT NULL DEFAULT '0' COMMENT '是否已评价',
  `status` varchar(30) NOT NULL DEFAULT 'pending_payment' COMMENT '订单状态',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  `buyer_hidden_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `orders_pk` (`order_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='订单表';

CREATE TABLE `payment_attempts` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `order_id` int NOT NULL,
  `active_order_id` int DEFAULT NULL,
  `provider` enum('wechat_pay','alipay') NOT NULL,
  `merchant_trade_no` varchar(64) NOT NULL,
  `provider_transaction_id` varchar(128) DEFAULT NULL,
  `amount_minor` bigint unsigned NOT NULL,
  `currency` enum('CNY') NOT NULL,
  `state` enum('creating','pending','closing','closed','paid','refunded','review','simulated') NOT NULL,
  `expires_at` timestamp(3) NOT NULL,
  `checkout_kind` enum('qr','redirect') DEFAULT NULL,
  `checkout_value` varchar(4096) DEFAULT NULL,
  `lease_token` varchar(64) DEFAULT NULL,
  `lease_until` timestamp(3) NULL DEFAULT NULL,
  `paid_at` timestamp(3) NULL DEFAULT NULL,
  `verified_at` timestamp(3) NULL DEFAULT NULL,
  `last_query_at` timestamp(3) NULL DEFAULT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `payment_merchant_trade_no` (`merchant_trade_no`),
  UNIQUE KEY `payment_active_order` (`active_order_id`),
  UNIQUE KEY `payment_provider_transaction` (`provider`,`provider_transaction_id`),
  KEY `payment_order_history` (`order_id`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `payment_notifications` (
  `event_hash` varchar(64) NOT NULL,
  `provider` enum('wechat_pay','alipay') NOT NULL,
  `kind` enum('payment','refund') NOT NULL,
  `payload_hash` varchar(64) NOT NULL,
  `merchant_reference` varchar(64) NOT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`event_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `payment_refunds` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `order_id` int NOT NULL,
  `after_sale_id` int NOT NULL,
  `payment_attempt_id` bigint unsigned NOT NULL,
  `provider` enum('wechat_pay','alipay') NOT NULL,
  `merchant_refund_no` varchar(64) NOT NULL,
  `provider_refund_id` varchar(128) DEFAULT NULL,
  `amount_minor` bigint unsigned NOT NULL,
  `total_minor` bigint unsigned NOT NULL,
  `currency` enum('CNY') NOT NULL,
  `state` enum('creating','pending','succeeded','failed','review') NOT NULL,
  `requested_by` int NOT NULL,
  `lease_token` varchar(64) DEFAULT NULL,
  `lease_until` timestamp(3) NULL DEFAULT NULL,
  `refunded_at` timestamp(3) NULL DEFAULT NULL,
  `verified_at` timestamp(3) NULL DEFAULT NULL,
  `last_query_at` timestamp(3) NULL DEFAULT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `payment_refund_order` (`order_id`),
  UNIQUE KEY `payment_refund_after_sale` (`after_sale_id`),
  UNIQUE KEY `payment_merchant_refund_no` (`merchant_refund_no`),
  UNIQUE KEY `payment_provider_refund` (`provider`,`provider_refund_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `plugin_registry` (
  `plugin_id` varchar(64) NOT NULL,
  `installed_version` int unsigned DEFAULT NULL,
  `state` enum('uninstalled','installed_disabled','preview_enabled') NOT NULL DEFAULT 'uninstalled',
  `revision` int unsigned NOT NULL DEFAULT '0',
  `updated_by` int DEFAULT NULL,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`plugin_id`),
  CONSTRAINT `plugin_registry_installation` CHECK ((((`state` = _utf8mb4'uninstalled') and (`installed_version` is null)) or ((`state` <> _utf8mb4'uninstalled') and (`installed_version` is not null) and (`installed_version` > 0))))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `plugin_registry_events` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `plugin_id` varchar(64) NOT NULL,
  `actor_user_id` int NOT NULL,
  `action` enum('install','enable_preview','disable','uninstall') NOT NULL,
  `from_state` enum('uninstalled','installed_disabled','preview_enabled') NOT NULL,
  `to_state` enum('uninstalled','installed_disabled','preview_enabled') NOT NULL,
  `revision` int unsigned NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `plugin_registry_event_revision` (`plugin_id`,`revision`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `pod_order_callbacks` (
  `event_id` char(36) NOT NULL,
  `sequence` int unsigned NOT NULL,
  `body_digest` char(64) NOT NULL,
  `payload` json NOT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`event_id`,`sequence`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `pod_order_event_nonces` (
  `nonce_hash` char(64) NOT NULL,
  `expires_at` datetime(3) NOT NULL,
  PRIMARY KEY (`nonce_hash`),
  KEY `pod_event_nonce_expiry` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `pod_order_outbox` (
  `event_id` char(36) NOT NULL,
  `order_id` int NOT NULL,
  `order_item_id` int NOT NULL,
  `event_type` varchar(32) NOT NULL,
  `customization_id` char(48) NOT NULL,
  `design_revision` char(64) NOT NULL,
  `selection_digest` char(64) NOT NULL,
  `snapshot_digest` char(64) NOT NULL,
  `host_snapshot_digest` char(64) NOT NULL,
  `payload` json NOT NULL,
  `delivery_state` enum('pending','leased','delivered','exhausted') NOT NULL DEFAULT 'pending',
  `attempts` int unsigned NOT NULL DEFAULT '0',
  `lease_until` datetime(3) DEFAULT NULL,
  `production_state` enum('queued','accepted','rendering','outputs_reported','failed') NOT NULL DEFAULT 'queued',
  `sequence` int unsigned NOT NULL DEFAULT '0',
  `outputs` json DEFAULT NULL,
  `failure_code` varchar(40) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`event_id`),
  UNIQUE KEY `pod_outbox_order_line_event` (`order_item_id`,`event_type`),
  KEY `pod_outbox_delivery` (`delivery_state`,`lease_until`,`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `product_categories` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(32) NOT NULL COMMENT '类别名称',
  `translations` json DEFAULT NULL,
  `parent_id` int NOT NULL DEFAULT '0' COMMENT '父类别id',
  `picture_url` varchar(255) DEFAULT NULL COMMENT '图片地址',
  `sort_no` int NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `product_categories_pk` (`name`),
  KEY `product_categories_parent_sort_idx` (`parent_id`,`sort_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='商品类别表';

CREATE TABLE `product_customization_configs` (
  `product_id` int NOT NULL,
  `revision` int unsigned NOT NULL,
  `published_revision` int unsigned DEFAULT NULL,
  `published_digest` char(64) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `published_preview` json DEFAULT NULL,
  `updated_by` int NOT NULL,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`product_id`),
  CONSTRAINT `product_customization_product_fk` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE,
  CONSTRAINT `product_customization_publication` CHECK ((((`published_revision` is null) and (`published_digest` is null)) or ((`published_revision` > 0) and (`published_revision` <= `revision`) and (`published_digest` is not null)))),
  CONSTRAINT `product_customization_revision` CHECK ((`revision` > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `product_customization_designs` (
  `product_id` int NOT NULL,
  `collection` varchar(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'custom_template',
  `artwork_id` int unsigned NOT NULL,
  `position` smallint unsigned NOT NULL,
  PRIMARY KEY (`product_id`,`artwork_id`),
  UNIQUE KEY `product_customization_order` (`product_id`,`position`),
  KEY `product_customization_artwork_fk` (`collection`,`artwork_id`),
  CONSTRAINT `product_customization_artwork_fk` FOREIGN KEY (`collection`, `artwork_id`) REFERENCES `customization_records` (`collection`, `id`) ON DELETE RESTRICT,
  CONSTRAINT `product_customization_config_fk` FOREIGN KEY (`product_id`) REFERENCES `product_customization_configs` (`product_id`) ON DELETE CASCADE,
  CONSTRAINT `product_customization_design_collection` CHECK ((`collection` = _utf8mb4'custom_template')),
  CONSTRAINT `product_customization_position` CHECK ((`position` < 50))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `product_customization_presentation` (
  `product_id` int NOT NULL,
  `draft` json NOT NULL,
  `published` json DEFAULT NULL,
  `published_mockup_assets` json DEFAULT NULL,
  `published_revision` int unsigned DEFAULT NULL,
  PRIMARY KEY (`product_id`),
  CONSTRAINT `customization_presentation_config_fk` FOREIGN KEY (`product_id`) REFERENCES `product_customization_configs` (`product_id`) ON DELETE CASCADE,
  CONSTRAINT `customization_presentation_revision` CHECK ((((`published` is null) and (`published_revision` is null)) or ((`published` is not null) and (`published_revision` > 0))))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `product_label_relations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `product_id` int NOT NULL,
  `label_id` int NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `product_label_relations_pk_2` (`product_id`,`label_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='商品和标签关联表';

CREATE TABLE `product_labels` (
  `id` int NOT NULL AUTO_INCREMENT,
  `category_id` int NOT NULL COMMENT '类别id',
  `name` varchar(100) NOT NULL COMMENT '名称',
  `translations` json DEFAULT NULL,
  `picture_url` varchar(255) DEFAULT NULL COMMENT '图片地址',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  `sort_no` int NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `product_labels_pk_2` (`name`),
  KEY `product_labels_category_idx` (`category_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='商品标签表';

CREATE TABLE `product_reviews` (
  `id` int NOT NULL AUTO_INCREMENT,
  `product_id` int NOT NULL COMMENT '商品id',
  `order_id` int NOT NULL COMMENT '订单id',
  `user_id` int NOT NULL COMMENT '用户id',
  `rating` int NOT NULL COMMENT '评分',
  `content` text COMMENT '评价的内容',
  `photo_urls` text COMMENT '上传的图片',
  `is_anonymous` tinyint(1) DEFAULT '0' COMMENT '是否匿名',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  `visible` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`),
  KEY `product_reviews_product_visible_rating_idx` (`product_id`,`visible`,`rating`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `product_sku_costs` (
  `sku_id` int NOT NULL,
  `cost_price` decimal(10,2) NOT NULL,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`sku_id`),
  CONSTRAINT `private_sku_cost` FOREIGN KEY (`sku_id`) REFERENCES `product_skus` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `product_skus` (
  `id` int NOT NULL AUTO_INCREMENT,
  `product_id` int NOT NULL COMMENT '商品id',
  `name` varchar(32) NOT NULL COMMENT '规格名称',
  `translations` json DEFAULT NULL,
  `price` decimal(10,2) NOT NULL COMMENT '价格',
  `original_price` decimal(10,2) DEFAULT NULL COMMENT '原价',
  `picture_url` varchar(200) NOT NULL COMMENT '图片地址',
  `gallery` json NOT NULL COMMENT '商品图库',
  `media_override` tinyint(1) NOT NULL DEFAULT '0',
  `attributes` json NOT NULL COMMENT '属性集合',
  `stocks` int NOT NULL DEFAULT '0' COMMENT '库存',
  `limits` int DEFAULT NULL COMMENT '购买限制数量',
  `sales` int NOT NULL DEFAULT '0' COMMENT '销量',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  `attribute_revision` int unsigned NOT NULL DEFAULT '1',
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `product_skus_product_stocks_idx` (`product_id`,`stocks`),
  KEY `product_skus_product_active_idx` (`product_id`,`deleted_at`,`stocks`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `products` (
  `id` int NOT NULL AUTO_INCREMENT,
  `category_id` int NOT NULL COMMENT '类别id',
  `name` varchar(100) NOT NULL COMMENT '名称',
  `translations` json DEFAULT NULL,
  `attribute_translations` json DEFAULT NULL,
  `variant_media` json DEFAULT NULL,
  `slug` varchar(100) DEFAULT NULL COMMENT '访问标识',
  `picture_url` varchar(200) NOT NULL COMMENT '图片地址',
  `description` text COMMENT '描述',
  `price` decimal(10,2) NOT NULL DEFAULT '0.00' COMMENT '最低价格',
  `original_price` decimal(10,2) DEFAULT NULL COMMENT '原价',
  `has_multiple_skus` tinyint(1) NOT NULL DEFAULT '0' COMMENT '是否有多个sku',
  `sales` int NOT NULL DEFAULT '0' COMMENT '销量',
  `rating` int NOT NULL DEFAULT '5' COMMENT '评分',
  `static_details` json DEFAULT NULL COMMENT '静态详情',
  `enabled` tinyint(1) NOT NULL DEFAULT '1',
  `sort_no` int NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  `detail_mode` enum('static','dynamic') NOT NULL DEFAULT 'static',
  `detail_template` varchar(80) DEFAULT NULL,
  `import_source` varchar(256) DEFAULT NULL,
  `launch_status` enum('scheduled','paused') DEFAULT NULL,
  `launch_starts_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `products_pk` (`name`),
  UNIQUE KEY `products_slug_unique` (`slug`),
  UNIQUE KEY `products_import_source_unique` (`import_source`),
  KEY `products_category_enabled_idx` (`category_id`,`enabled`),
  KEY `products_enabled_sales_idx` (`enabled`,`sales`,`id`),
  KEY `products_launch_status_time_idx` (`launch_status`,`enabled`,`launch_starts_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='商品表';

CREATE TABLE `dynamic_product_pages` (
  `id` int NOT NULL AUTO_INCREMENT,
  `draft_name` varchar(80) NOT NULL,
  `draft_format` enum('tsx','jsx','html') NOT NULL,
  `draft_data` json NOT NULL,
  `draft_revision` int unsigned NOT NULL DEFAULT '1',
  `published_data` json DEFAULT NULL,
  `published_at` timestamp NULL DEFAULT NULL,
  `published_by` int DEFAULT NULL,
  `updated_by` int NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `dynamic_product_pages_updated_idx` (`updated_at`),
  KEY `dynamic_product_pages_name_idx` (`draft_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `dynamic_product_page_bindings` (
  `product_id` int NOT NULL,
  `slot` varchar(64) NOT NULL DEFAULT '__draft',
  `label` varchar(50) NOT NULL DEFAULT '',
  `translations` json DEFAULT NULL,
  `sort_no` int NOT NULL DEFAULT '0',
  `page_id` int NOT NULL,
  `updated_by` int NOT NULL,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`product_id`,`slot`),
  KEY `dynamic_product_page_bindings_page_idx` (`page_id`),
  CONSTRAINT `dynamic_product_page_bindings_product_fk` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE,
  CONSTRAINT `dynamic_product_page_bindings_page_fk` FOREIGN KEY (`page_id`) REFERENCES `dynamic_product_pages` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `review_moderation_events` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `review_id` int NOT NULL,
  `actor_id` int NOT NULL,
  `visible` tinyint(1) NOT NULL,
  `reason` varchar(240) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`),
  KEY `moderation_review` (`review_id`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `shipping_addresses` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `recipient_name` varchar(50) NOT NULL COMMENT '收货人姓名',
  `recipient_phone` varchar(11) NOT NULL COMMENT '收货人手机号',
  `city` json NOT NULL COMMENT '收货城市',
  `address` varchar(50) NOT NULL COMMENT '收货地址',
  `label` varchar(10) DEFAULT NULL COMMENT '标签',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='收货地址表';

CREATE TABLE `users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) DEFAULT NULL COMMENT '昵称',
  `avatar_url` varchar(255) DEFAULT NULL COMMENT '头像',
  `gender` enum('male','female') DEFAULT NULL COMMENT '性别',
  `phone` varchar(11) DEFAULT NULL,
  `email` varchar(254) DEFAULT NULL,
  `password` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `session_version` int NOT NULL DEFAULT '1',
  `enabled` tinyint(1) NOT NULL DEFAULT '1',
  `analytics_opt_in` tinyint(1) NOT NULL DEFAULT '0',
  `email_verified_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `phone` (`phone`),
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='用户表';

CREATE TABLE `videos` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(32) NOT NULL COMMENT '名称',
  `translations` json DEFAULT NULL,
  `description` varchar(64) DEFAULT NULL COMMENT '描述',
  `cover_url` varchar(200) NOT NULL COMMENT '封面地址',
  `video_url` varchar(200) NOT NULL COMMENT '视频地址',
  `sort_no` int NOT NULL DEFAULT '0',
  `enabled` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='视频表';

CREATE TABLE `storefront_seo_settings` (
  scope VARCHAR(40) NOT NULL PRIMARY KEY,
  site_title VARCHAR(120) NOT NULL,
  meta_title VARCHAR(200) NOT NULL,
  meta_description VARCHAR(500) NOT NULL,
  updated_by INT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `storefront_appearance_settings` (
  id INT NOT NULL PRIMARY KEY,
  artwork_engine ENUM('canvas','svg') NOT NULL DEFAULT 'canvas',
  mode ENUM('off','on','scheduled') NOT NULL DEFAULT 'off',
  starts_at BIGINT NULL,
  ends_at BIGINT NULL,
  updated_by INT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO plugin_registry (plugin_id) VALUES ('mipod');
INSERT INTO customization_meta(id,next_id) VALUES(1,1);

SET FOREIGN_KEY_CHECKS = @mishop_previous_fk_checks;
