-- ADDITIVE ledger migration. Apply only after backup and in a quiescent
-- environment. Do NOT backfill fake provider transactions from legacy demos.
-- orders.status is VARCHAR(30) in the actual MiShop schema: refunded fits without DDL.
CREATE TABLE payment_attempts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  active_order_id INT NULL,
  provider ENUM('wechat_pay','alipay') NOT NULL,
  merchant_trade_no VARCHAR(64) NOT NULL,
  provider_transaction_id VARCHAR(128) NULL,
  amount_minor BIGINT UNSIGNED NOT NULL,
  currency ENUM('CNY') NOT NULL,
  state ENUM('creating','pending','closing','closed','paid','refunded','review') NOT NULL,
  expires_at TIMESTAMP(3) NOT NULL,
  checkout_kind ENUM('qr','redirect') NULL,
  checkout_value VARCHAR(4096) NULL,
  lease_token VARCHAR(64) NULL,
  lease_until TIMESTAMP(3) NULL,
  paid_at TIMESTAMP(3) NULL,
  verified_at TIMESTAMP(3) NULL,
  last_query_at TIMESTAMP(3) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY payment_merchant_trade_no (merchant_trade_no),
  UNIQUE KEY payment_active_order (active_order_id),
  UNIQUE KEY payment_provider_transaction (provider, provider_transaction_id),
  INDEX payment_order_history (order_id,id)
) ENGINE=InnoDB;
CREATE TABLE payment_refunds (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  after_sale_id INT NOT NULL,
  payment_attempt_id BIGINT UNSIGNED NOT NULL,
  provider ENUM('wechat_pay','alipay') NOT NULL,
  merchant_refund_no VARCHAR(64) NOT NULL,
  provider_refund_id VARCHAR(128) NULL,
  amount_minor BIGINT UNSIGNED NOT NULL,
  total_minor BIGINT UNSIGNED NOT NULL,
  currency ENUM('CNY') NOT NULL,
  state ENUM('creating','pending','succeeded','failed','review') NOT NULL,
  requested_by INT NOT NULL,
  lease_token VARCHAR(64) NULL,
  lease_until TIMESTAMP(3) NULL,
  refunded_at TIMESTAMP(3) NULL,
  verified_at TIMESTAMP(3) NULL,
  last_query_at TIMESTAMP(3) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY payment_refund_order (order_id),
  UNIQUE KEY payment_refund_after_sale (after_sale_id),
  UNIQUE KEY payment_merchant_refund_no (merchant_refund_no),
  UNIQUE KEY payment_provider_refund (provider,provider_refund_id)
) ENGINE=InnoDB;
CREATE TABLE payment_notifications (
  event_hash VARCHAR(64) PRIMARY KEY,
  provider ENUM('wechat_pay','alipay') NOT NULL,
  kind ENUM('payment','refund') NOT NULL,
  payload_hash VARCHAR(64) NOT NULL,
  merchant_reference VARCHAR(64) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB;
ALTER TABLE after_sale_requests MODIFY COLUMN state ENUM(
  'requested','return_required','return_sent','refund_pending','rejected','withdrawn','refunded'
) NOT NULL;
