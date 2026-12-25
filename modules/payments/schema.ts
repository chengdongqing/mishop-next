import {
  bigint,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  serial,
  timestamp,
  unique,
  varchar,
} from "drizzle-orm/mysql-core";

export const paymentAttempts = mysqlTable(
  "payment_attempts",
  {
    id: serial("id").primaryKey(),
    orderId: int("order_id").notNull(),
    // Held until a trusted paid/closed transition and the order transaction
    // finalize. Multiple historical attempts may have NULL, but only one active.
    activeOrderId: int("active_order_id"),
    provider: mysqlEnum("provider", ["wechat_pay", "alipay"]).notNull(),
    merchantTradeNo: varchar("merchant_trade_no", { length: 64 }).notNull(),
    providerTransactionId: varchar("provider_transaction_id", { length: 128 }),
    amountMinor: bigint("amount_minor", { mode: "number", unsigned: true }).notNull(),
    currency: mysqlEnum("currency", ["CNY"]).notNull(),
    state: mysqlEnum("state", [
      "creating",
      "pending",
      "closing",
      "closed",
      "paid",
      "refunded",
      "review",
      "simulated",
    ]).notNull(),
    expiresAt: timestamp("expires_at", { fsp: 3 }).notNull(),
    checkoutKind: mysqlEnum("checkout_kind", ["qr", "redirect"]),
    checkoutValue: varchar("checkout_value", { length: 4096 }),
    leaseToken: varchar("lease_token", { length: 64 }),
    leaseUntil: timestamp("lease_until", { fsp: 3 }),
    paidAt: timestamp("paid_at", { fsp: 3 }),
    verifiedAt: timestamp("verified_at", { fsp: 3 }),
    lastQueryAt: timestamp("last_query_at", { fsp: 3 }),
    createdAt: timestamp("created_at", { fsp: 3 }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { fsp: 3 }).defaultNow().onUpdateNow(),
  },
  (t) => [
    unique("payment_merchant_trade_no").on(t.merchantTradeNo),
    unique("payment_active_order").on(t.activeOrderId),
    unique("payment_provider_transaction").on(t.provider, t.providerTransactionId),
    index("payment_order_history").on(t.orderId, t.id),
  ],
);

export const paymentRefunds = mysqlTable(
  "payment_refunds",
  {
    id: serial("id").primaryKey(),
    orderId: int("order_id").notNull(),
    afterSaleId: int("after_sale_id").notNull(),
    paymentAttemptId: bigint("payment_attempt_id", { mode: "number", unsigned: true }).notNull(),
    provider: mysqlEnum("provider", ["wechat_pay", "alipay"]).notNull(),
    merchantRefundNo: varchar("merchant_refund_no", { length: 64 }).notNull(),
    providerRefundId: varchar("provider_refund_id", { length: 128 }),
    amountMinor: bigint("amount_minor", { mode: "number", unsigned: true }).notNull(),
    totalMinor: bigint("total_minor", { mode: "number", unsigned: true }).notNull(),
    currency: mysqlEnum("currency", ["CNY"]).notNull(),
    state: mysqlEnum("state", ["creating", "pending", "succeeded", "failed", "review"]).notNull(),
    requestedBy: int("requested_by").notNull(),
    leaseToken: varchar("lease_token", { length: 64 }),
    leaseUntil: timestamp("lease_until", { fsp: 3 }),
    refundedAt: timestamp("refunded_at", { fsp: 3 }),
    verifiedAt: timestamp("verified_at", { fsp: 3 }),
    lastQueryAt: timestamp("last_query_at", { fsp: 3 }),
    createdAt: timestamp("created_at", { fsp: 3 }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { fsp: 3 }).defaultNow().onUpdateNow(),
  },
  (t) => [
    // Existing after-sales supports one whole-order refund only.
    unique("payment_refund_order").on(t.orderId),
    unique("payment_refund_after_sale").on(t.afterSaleId),
    unique("payment_merchant_refund_no").on(t.merchantRefundNo),
    unique("payment_provider_refund").on(t.provider, t.providerRefundId),
  ],
);

export const paymentNotifications = mysqlTable("payment_notifications", {
  eventHash: varchar("event_hash", { length: 64 }).primaryKey(),
  provider: mysqlEnum("provider", ["wechat_pay", "alipay"]).notNull(),
  kind: mysqlEnum("kind", ["payment", "refund"]).notNull(),
  payloadHash: varchar("payload_hash", { length: 64 }).notNull(),
  merchantReference: varchar("merchant_reference", { length: 64 }).notNull(),
  createdAt: timestamp("created_at", { fsp: 3 }).defaultNow().notNull(),
});
