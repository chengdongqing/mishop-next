import assert from "node:assert/strict";
import { getDatabase, closeDatabase } from "../../src/infrastructure/database";
import { readFlashOffers } from "../../src/modules/flash-sale/read";
import { finalizeOrderCancellation } from "../../src/modules/payments/repository";
import { saveFlashSession } from "../../src/modules/flash-sale/admin-write";
import { writeCart } from "../../src/modules/cart/write";
import { placeOrder } from "../../src/modules/orders/create";
import { applyVerifiedPayment, createOwnedPayment } from "../../src/modules/payments/repository";
import { applyVerifiedRefund, startWholeOrderRefund } from "../../src/modules/payments/refunds";
import type {
  PaymentAdapter,
  PaymentQueryResult,
  RefundResult,
} from "../../src/modules/payments/protocol";
import { admitFlash } from "../../src/modules/flash-sale/admission";
import Redis from "ioredis";
import type { RowDataPacket, ResultSetHeader } from "mysql2/promise";
const url = new URL(process.env.DATABASE_URL ?? "");
if (
  process.env.MISHOP_FLASH_FIXTURE !== "1" ||
  url.hostname !== "127.0.0.1" ||
  url.pathname !== "/mishop_test" ||
  url.port === "3306"
)
  throw Error("isolated fixture required");
const db = getDatabase(),
  pool = db.$client;
const insert = async (q: string, params: unknown[] = []) =>
  Number((await pool.query<ResultSetHeader>(q, params))[0].insertId);
const rows = async (q: string, params: unknown[] = []) =>
  (await pool.query<RowDataPacket[]>(q, params))[0];
let redis: Redis | undefined;
try {
  assert.equal((await rows("SELECT COUNT(*) n FROM flash_sale_sessions"))[0].n, 0);
  const prod = await insert(
    "INSERT INTO products(name,picture_url,price,category_id,enabled) VALUES('FLASH_FIXTURE_PRODUCT','/logo.png',100,1,1)",
  );
  const sku = await insert(
    "INSERT INTO product_skus(product_id,name,price,picture_url,gallery,attributes,stocks) VALUES(?,'FLASH_FIXTURE_VARIANT',100,'/logo.png',JSON_ARRAY(),JSON_ARRAY(),8)",
    [prod],
  );
  const session = await insert(
    "INSERT INTO flash_sale_sessions(title,starts_at,ends_at,enabled) VALUES('FLASH_FIXTURE_EVENT',UTC_TIMESTAMP(3)-INTERVAL 1 MINUTE,UTC_TIMESTAMP(3)+INTERVAL 5 MINUTE,1)",
  );
  const item = await insert(
    "INSERT INTO flash_sale_items(session_id,sku_id,price,capacity,per_user_limit) VALUES(?,?,50,6,1)",
    [session, sku],
  );
  const accounts = await Promise.all(
    Array.from({ length: 26 }, async (_, i) => {
      const userId = await insert(
        "INSERT INTO users(name,email,email_verified_at) VALUES(?,?,NOW())",
        [`FLASH_FIXTURE_${i}`, `flash-fixture-${i}@example.test`],
      );
      const addressId = await insert(
        "INSERT INTO shipping_addresses(user_id,recipient_name,recipient_phone,city,address) VALUES(?,'Fixture','10000000000',JSON_ARRAY(),'Fixture')",
        [userId],
      );
      return { userId, addressId };
    }),
  );
  const quotes = new Map<
    number,
    {
      id: number;
      skuId: number;
      quantity: number;
      price: string;
      attributeRevision: number;
      flashItemId: number;
    }
  >();
  const prepare = async (i: number, itemId = item, price = "50.00") => {
    // Synthetic fixture only: remove old rejected quotes before choosing another event.
    await pool.query("DELETE FROM cart_items WHERE user_id=? AND sku_id=?", [
      accounts[i].userId,
      sku,
    ]);
    await writeCart(
      db,
      accounts[i].userId,
      [
        {
          skuId: sku,
          quantity: 1,
          attributeRevision: 1,
          flashItemId: itemId,
          flashUnitPrice: price,
        },
      ],
      "add",
    );
    const line = (
      await rows("SELECT id FROM cart_items WHERE user_id=? AND sku_id=?", [
        accounts[i].userId,
        sku,
      ])
    )[0];
    quotes.set(i, {
      id: Number(line.id),
      skuId: sku,
      quantity: 1,
      price,
      attributeRevision: 1,
      flashItemId: itemId,
    });
  };
  const buy = (
    i: number,
    overrides: Partial<NonNullable<ReturnType<typeof quotes.get>>> = {},
    address = accounts[i].addressId,
  ) => placeOrder(db, accounts[i].userId, address, [{ ...quotes.get(i)!, ...overrides }]);
  assert.equal((await readFlashOffers(db, { skuId: sku }))[0].remaining, 6);
  await Promise.all(accounts.map((_, i) => prepare(i)));
  await assert.rejects(() => buy(0, { price: "1.00" }), /价格/);
  await assert.rejects(() => buy(0, {}, accounts[1].addressId), /地址/);
  await assert.rejects(() => buy(0, { attributeRevision: 2 }), /规格|变化/);
  const replay = await Promise.allSettled([buy(0), buy(0)]);
  assert.equal(replay.filter((r) => r.status === "fulfilled").length, 1);
  const firstOrder = (
    replay.find((r) => r.status === "fulfilled") as PromiseFulfilledResult<number>
  ).value;
  await assert.rejects(() => prepare(0), /限购/);
  const start = performance.now();
  const burst = await Promise.allSettled(Array.from({ length: 24 }, (_, i) => buy(i + 1)));
  const duration = Math.round(performance.now() - start);
  const fulfilled = burst.filter((x) => x.status === "fulfilled");
  assert.equal(fulfilled.length, 5);
  assert.equal((await rows("SELECT stocks FROM product_skus WHERE id=?", [sku]))[0].stocks, 2);
  assert.equal(
    (await rows("SELECT reserved FROM flash_sale_items WHERE id=?", [item]))[0].reserved,
    6,
  );
  assert.equal(
    (await rows("SELECT COUNT(*) n FROM flash_sale_allocations WHERE item_id=?", [item]))[0].n,
    6,
  );
  const snapshots = await rows(
    "SELECT o.payable_amount,i.price,i.quantity,a.unit_price,a.ordinary_price FROM flash_sale_allocations a JOIN orders o ON o.id=a.order_id JOIN order_items i ON i.order_id=o.id WHERE a.item_id=?",
    [item],
  );
  assert.equal(snapshots.length, 6);
  for (const r of snapshots) {
    assert.equal(r.payable_amount, "50.00");
    assert.equal(r.price, "50.00");
    assert.equal(r.unit_price, "50.00");
    assert.equal(r.ordinary_price, "100.00");
  }
  console.log(
    `24 concurrent requests, 5 admitted after 1 previous reservation, ${duration} ms; no oversell / negative stock / duplicate order`,
  );
  await pool.query("UPDATE orders SET created_at='2000-01-01 00:00:00' WHERE id=?", [firstOrder]);
  const cancels = await Promise.all([
    finalizeOrderCancellation(db, firstOrder, { timeout: true }),
    finalizeOrderCancellation(db, firstOrder, { timeout: true }),
  ]);
  assert.equal(cancels.filter(Boolean).length, 1);
  assert.equal(
    (await rows("SELECT reserved FROM flash_sale_items WHERE id=?", [item]))[0].reserved,
    5,
  );
  assert.equal((await rows("SELECT stocks FROM product_skus WHERE id=?", [sku]))[0].stocks, 3);
  await buy(25);
  assert.equal(
    (await rows("SELECT reserved FROM flash_sale_items WHERE id=?", [item]))[0].reserved,
    6,
  );
  await pool.query(
    "UPDATE flash_sale_sessions SET ends_at=UTC_TIMESTAMP(3)-INTERVAL 1 SECOND WHERE id=?",
    [session],
  );
  const rejectedIndex = burst.findIndex((r) => r.status === "rejected") + 1;
  assert(rejectedIndex > 0);
  await assert.rejects(() => buy(rejectedIndex), /结束/);
  assert.equal(
    (await readFlashOffers(db)).some((x) => x.id === item),
    false,
  );
  assert.equal(
    (await readFlashOffers(db, { skuId: sku })).some((offer) => offer.id === item),
    false,
  );
  // Historical item lookup remains available for internal diagnostics.
  assert.equal((await readFlashOffers(db, { itemId: item }))[0].id, item);
  console.log(
    "Idempotent timeout release, replenishment, forged amount, address owner, stale SKU, ended event and immutable price verified",
  );
  const nextDraft = {
    title: "FLASH_FIXTURE_SECOND",
    startsAt: new Date().toISOString(),
    endsAt: new Date(Date.now() + 300000).toISOString(),
    enabled: true,
    items: [{ skuId: sku, price: "49.00", capacity: 20, perUserLimit: 1 }],
  };
  assert.equal((await saveFlashSession(db, accounts[0].userId, nextDraft)).ok, false);
  const admin = await saveFlashSession(db, 1, nextDraft);
  assert(admin.ok, admin.ok ? "" : admin.error);
  const second = admin.data;
  assert.equal((await saveFlashSession(db, 1, { ...nextDraft, title: "OVERLAP" })).ok, false);
  const item2 = Number(
    (await rows("SELECT id FROM flash_sale_items WHERE session_id=?", [second]))[0].id,
  );
  await pool.query("UPDATE product_skus SET stocks=3 WHERE id=?", [sku]);
  await Promise.all(Array.from({ length: 11 }, (_, i) => prepare(i, item2, "49.00")));
  const race = await Promise.allSettled(Array.from({ length: 11 }, (_, i) => buy(i)));
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 3);
  assert.equal((await rows("SELECT stocks FROM product_skus WHERE id=?", [sku]))[0].stocks, 0);
  const reserved = Number(
    (await rows("SELECT reserved FROM flash_sale_items WHERE id=?", [item2]))[0].reserved,
  );
  assert.equal(reserved, 3);
  assert.equal(
    (
      await saveFlashSession(db, 1, {
        ...nextDraft,
        id: second,
        items: [{ ...nextDraft.items[0], capacity: 1 }],
      })
    ).ok,
    false,
  );
  assert.equal(
    (await saveFlashSession(db, 1, { ...nextDraft, id: second, enabled: false })).ok,
    true,
  );
  assert(
    (await rows("SELECT COUNT(*) n FROM content_edit_events WHERE resource='flash-sale'"))[0].n >=
      2,
  );
  console.log(
    "Actual admin permission, overlapping SKU rejection, capacity safeguards and audit; concurrent cart checkout shares physical stock and allocation lock",
  );
  // Use the real payment/refund ledger with a fake provider strictly in this fixture.
  const refundable = fulfilled[0].value;
  const owner = Number(
    (await rows("SELECT user_id FROM orders WHERE id=?", [refundable]))[0].user_id,
  );
  const denied = async () => {
    throw Error("Unexpected external method");
  };
  const adapter: PaymentAdapter = {
    provider: "wechat_pay",
    create: async () => ({ kind: "qr", value: "weixin://wxpay/bizpayurl?fixture=1" }),
    query: async (merchantTradeNo) => ({ status: "waiting", merchantTradeNo }),
    close: async () => false,
    refund: async (input) => ({
      status: "pending",
      ...input,
      providerRefundId: "flash-refund-fixture",
      refundedAt: null,
    }),
    queryRefund: denied,
    paymentNotice: denied,
  };
  await createOwnedPayment(db, owner, refundable, adapter);
  const attempt = (
    await rows("SELECT merchant_trade_no FROM payment_attempts WHERE order_id=?", [refundable])
  )[0];
  const paid: PaymentQueryResult = {
    status: "paid",
    merchantTradeNo: attempt.merchant_trade_no,
    transactionId: "flash-fixture-paid",
    amountMinor: 5000,
    currency: "CNY",
    paidAt: new Date(),
  };
  await applyVerifiedPayment(db, "wechat_pay", paid);
  const refundId = await insert(
    "INSERT INTO after_sale_requests(order_id,user_id,kind,state,reason,amount) VALUES(?,?, 'refund','refund_pending','Fixture',50)",
    [refundable, owner],
  );
  assert.equal(await startWholeOrderRefund(db, 1, refundId, () => adapter), "pending");
  const refund = (
    await rows("SELECT merchant_refund_no FROM payment_refunds WHERE order_id=?", [refundable])
  )[0];
  const success: RefundResult = {
    status: "succeeded",
    merchantRefundNo: refund.merchant_refund_no,
    merchantTradeNo: paid.merchantTradeNo,
    transactionId: paid.transactionId,
    providerRefundId: "flash-refund-fixture",
    totalMinor: 5000,
    refundMinor: 5000,
    currency: "CNY",
    refundedAt: new Date(),
  };
  const beforeStock = (await rows("SELECT stocks FROM product_skus WHERE id=?", [sku]))[0].stocks;
  const beforeReservation = (
    await rows("SELECT reserved FROM flash_sale_items WHERE id=?", [item])
  )[0].reserved;
  await assert.rejects(() =>
    applyVerifiedRefund(db, "wechat_pay", { ...success, refundMinor: 4999 }),
  );
  assert.deepEqual(
    await Promise.all([
      applyVerifiedRefund(db, "wechat_pay", success),
      applyVerifiedRefund(db, "wechat_pay", success),
    ]),
    ["succeeded", "succeeded"],
  );
  assert.equal(
    (await rows("SELECT stocks FROM product_skus WHERE id=?", [sku]))[0].stocks,
    beforeStock + 1,
  );
  assert.equal(
    (await rows("SELECT reserved FROM flash_sale_items WHERE id=?", [item]))[0].reserved,
    beforeReservation - 1,
  );
  assert(
    (await rows("SELECT released_at FROM flash_sale_allocations WHERE order_id=?", [refundable]))[0]
      .released_at,
  );
  assert.equal(
    (await rows("SELECT status FROM orders WHERE id=?", [refundable]))[0].status,
    "refunded",
  );
  console.log(
    "Verified payment + duplicate verified refund ledger restored actual stock and activity allocation exactly once (mock provider, no money movement)",
  );
  const redisURL = new URL(process.env.REDIS_URL ?? "");
  assert.equal(redisURL.hostname, "127.0.0.1");
  assert.notEqual(redisURL.port, "6379");
  redis = new Redis(redisURL.href, { maxRetriesPerRequest: 1 });
  const same = await Promise.all(Array.from({ length: 8 }, () => admitFlash(redis!, 111)));
  assert.equal(same.filter(Boolean).length, 2);
  await new Promise((r) => setTimeout(r, 1100));
  const all = await Promise.all(Array.from({ length: 40 }, (_, i) => admitFlash(redis!, 1000 + i)));
  assert.equal(all.filter(Boolean).length, 20);
  await redis.quit();
  assert.equal(await admitFlash(redis, 111), false);
  console.log("Redis: 2/account/s, 20 global/s; disconnected fails closed");
} finally {
  redis?.disconnect();
  await closeDatabase();
}
