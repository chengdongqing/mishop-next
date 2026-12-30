/** Transaction-level promotion cart tests; requires disposable fully initialized MySQL/Redis only. */
import assert from "node:assert/strict";
import { getDatabase, closeDatabase } from "../../src/infrastructure/database";
import { writeCart, patchCart, acceptCartReprice } from "../../src/modules/cart/write";
import { readCart, readCheckout } from "../../src/modules/cart/read";
import { placeOrder } from "../../src/modules/orders/create";
import { readFlashOrderInfo } from "../../src/modules/flash-sale/read";
import { cancelOrderSafely } from "../../src/modules/payments/service";
import { finalizeOrderCancellation } from "../../src/modules/payments/repository";
import { applyVerifiedPayment, createOwnedPayment } from "../../src/modules/payments/repository";
import { applyVerifiedRefund, startWholeOrderRefund } from "../../src/modules/payments/refunds";
import type {
  PaymentAdapter,
  PaymentQueryResult,
  RefundResult,
} from "../../src/modules/payments/protocol";
import type { RowDataPacket, ResultSetHeader } from "mysql2/promise";
const url = new URL(process.env.DATABASE_URL ?? "");
assert.equal(process.env.MISHOP_FLASH_CART_FIXTURE, "1");
assert.equal(url.hostname, "127.0.0.1");
assert.equal(url.pathname, "/mishop_test");
assert(url.port && url.port !== "3306");
const db = getDatabase(),
  pool = db.$client;
const insert = async (q: string, args: unknown[] = []) =>
  Number((await pool.query<ResultSetHeader>(q, args))[0].insertId);
const rows = async (q: string, args: unknown[] = []) =>
  (await pool.query<RowDataPacket[]>(q, args))[0];
try {
  assert.equal(
    (await rows("SELECT COUNT(*) n FROM products WHERE name LIKE 'PROMO_CART_FIXTURE_%'"))[0].n,
    0,
  );
  const makeSku = async (name: string, price: number, stock = 8) => {
    const product = await insert(
      "INSERT INTO products(name,picture_url,price,category_id,enabled) VALUES(?,'/logo.png',?,1,1)",
      ["PROMO_CART_FIXTURE_" + name, price],
    );
    return insert(
      "INSERT INTO product_skus(product_id,name,price,picture_url,gallery,attributes,stocks) VALUES(?,?,?,'/logo.png',JSON_ARRAY(),JSON_ARRAY(),?)",
      [product, name, price, stock],
    );
  };
  const a = await makeSku("A", 100),
    b = await makeSku("B", 80),
    ordinary = await makeSku("NORMAL", 20),
    last = await makeSku("LAST", 10, 1);
  const owner = async (name: string) => {
    const userId = await insert(
      "INSERT INTO users(name,email,email_verified_at) VALUES(?,?,NOW())",
      [name, name + "@example.invalid"],
    );
    const addressId = await insert(
      "INSERT INTO shipping_addresses(user_id,recipient_name,recipient_phone,city,address) VALUES(?,'Fixture','10000000000',JSON_ARRAY(),'Fixture Road')",
      [userId],
    );
    return { userId, addressId };
  };
  const u = await owner("promo-cart-a"),
    v = await owner("promo-cart-b"),
    w = await owner("promo-cart-c");
  // One ordinary row predates the sale, the other is added during the promotion.
  await writeCart(
    db,
    u.userId,
    [
      { skuId: a, quantity: 1 },
      { skuId: ordinary, quantity: 2 },
    ],
    "add",
  );
  const session = await insert(
    "INSERT INTO flash_sale_sessions(title,starts_at,ends_at,enabled) VALUES('PROMO_CART_FIXTURE',UTC_TIMESTAMP(3)-INTERVAL 1 MINUTE,UTC_TIMESTAMP(3)+INTERVAL 15 MINUTE,1)",
  );
  const ia = await insert(
    "INSERT INTO flash_sale_items(session_id,sku_id,price,capacity,per_user_limit) VALUES(?,?,50,7,2)",
    [session, a],
  );
  const ib = await insert(
    "INSERT INTO flash_sale_items(session_id,sku_id,price,capacity,per_user_limit) VALUES(?,?,30,7,2)",
    [session, b],
  );
  const il = await insert(
    "INSERT INTO flash_sale_items(session_id,sku_id,price,capacity,per_user_limit) VALUES(?,?,5,1,1)",
    [session, last],
  );
  await writeCart(db, u.userId, [{ skuId: b, quantity: 1 }], "add");
  const bound = (
    await rows(
      "SELECT flash_item_id,flash_unit_price FROM cart_items WHERE user_id=? AND sku_id=?",
      [u.userId, b],
    )
  )[0];
  assert.equal(Number(bound.flash_item_id), ib);
  assert.equal(bound.flash_unit_price, "30.00");
  const checkout = async (userId: number) => {
    const c = await readCheckout(db, userId);
    assert(c, "valid checked checkout required");
    return {
      summary: c.summary,
      expected: c.products.map((p) => ({
        id: p.id!,
        skuId: p.skuId,
        quantity: p.quantity,
        price: p.price,
        attributeRevision: p.attributeRevision,
        lineKey: p.lineKey,
        flashItemId: p.flashItemId ?? null,
      })),
    };
  };
  const preview = await checkout(u.userId);
  assert.deepEqual(preview.summary, {
    productsCount: 4,
    productsAmount: "220",
    discountAmount: "100",
    shippingFee: "0",
    payableAmount: "120",
  });
  assert.equal(preview.expected.find((x) => x.skuId === a)?.flashItemId, ia);
  const beforeOrders = (await rows("SELECT COUNT(*) n FROM orders"))[0].n;
  await assert.rejects(() => placeOrder(db, u.userId, v.addressId, preview.expected), /地址/);
  await assert.rejects(
    () =>
      placeOrder(
        db,
        u.userId,
        u.addressId,
        preview.expected.map((x) => (x.skuId === b ? { ...x, flashItemId: ia } : x)),
      ),
    /价格|变化/,
  );
  await assert.rejects(
    () =>
      placeOrder(
        db,
        u.userId,
        u.addressId,
        preview.expected.map((x) => (x.skuId === b ? { ...x, price: "0.01" } : x)),
      ),
    /价格|变化/,
  );
  assert.equal((await rows("SELECT COUNT(*) n FROM orders"))[0].n, beforeOrders);
  const creates = await Promise.allSettled([
    placeOrder(db, u.userId, u.addressId, preview.expected),
    placeOrder(db, u.userId, u.addressId, preview.expected),
  ]);
  const good = creates.filter((r): r is PromiseFulfilledResult<number> => r.status === "fulfilled");
  assert.equal(good.length, 1);
  const order = good[0].value;
  const totals = (
    await rows("SELECT products_amount,discount_amount,payable_amount FROM orders WHERE id=?", [
      order,
    ])
  )[0];
  assert.equal(totals.products_amount, "220.00");
  assert.equal(totals.discount_amount, "100.00");
  assert.equal(totals.payable_amount, "120.00");
  const detail = await readFlashOrderInfo(db, order);
  assert.equal(detail.length, 2);
  assert.deepEqual(
    detail.map((x) => x.price),
    ["50.00", "30.00"],
  );
  assert.deepEqual(
    (
      await rows("SELECT reserved FROM flash_sale_items WHERE id IN (?,?) ORDER BY id", [ia, ib])
    ).map((r) => r.reserved),
    [1, 1],
  );
  assert.deepEqual(
    (
      await rows("SELECT stocks FROM product_skus WHERE id IN (?,?,?) ORDER BY id", [
        a,
        b,
        ordinary,
      ])
    ).map((r) => r.stocks),
    [7, 7, 6],
  );
  assert.equal(
    (await rows("SELECT COUNT(*) n FROM cart_items WHERE user_id=?", [u.userId]))[0].n,
    0,
  );
  assert.equal(
    (
      await Promise.all([
        finalizeOrderCancellation(db, order, { userId: u.userId }),
        finalizeOrderCancellation(db, order, { userId: u.userId }),
      ])
    ).filter(Boolean).length,
    1,
  );
  assert.deepEqual(
    (
      await rows("SELECT reserved FROM flash_sale_items WHERE id IN (?,?) ORDER BY id", [ia, ib])
    ).map((r) => r.reserved),
    [0, 0],
  );
  assert.deepEqual(
    (
      await rows("SELECT stocks FROM product_skus WHERE id IN (?,?,?) ORDER BY id", [
        a,
        b,
        ordinary,
      ])
    ).map((r) => r.stocks),
    [8, 8, 8],
  );
  assert(
    (await rows("SELECT released_at FROM flash_sale_allocations WHERE order_id=?", [order])).every(
      (r) => r.released_at,
    ),
  );
  console.log(
    "Two promotion rows + ordinary checkout exact totals; forged quote/price/address, concurrent duplicate checkout and multi-allocation cancellation verified",
  );
  await writeCart(db, v.userId, [{ skuId: b, quantity: 1 }], "add");
  const expired = await checkout(v.userId);
  await pool.query("UPDATE flash_sale_items SET price=31 WHERE id=?", [ib]);
  assert.equal(await readCheckout(db, v.userId), null);
  const invalid = (await readCart(db, v.userId)).find((r) => r.skuId === b)!;
  assert.equal(invalid.price, "31.00");
  assert.equal(invalid.flashUnitPrice, "30.00");
  assert.deepEqual(invalid.flashReprice, { flashItemId: ib, price: "31.00" });
  assert(invalid.flashIssue);
  await assert.rejects(() => placeOrder(db, v.userId, v.addressId, expired.expected), /价格/);
  await pool.query("UPDATE flash_sale_items SET price=30 WHERE id=?", [ib]);
  const qty = (
    await rows("SELECT id FROM cart_items WHERE user_id=? AND sku_id=?", [v.userId, b])
  )[0].id;
  assert.equal((await patchCart(db, v.userId, { id: qty, quantity: 3 })).ok, false);
  await pool.query("UPDATE flash_sale_sessions SET enabled=0 WHERE id=?", [session]);
  assert.equal(await readCheckout(db, v.userId), null);
  await assert.rejects(() => placeOrder(db, v.userId, v.addressId, expired.expected), /结束/);
  const restored = (await readCart(db, v.userId)).find((r) => r.skuId === b)!;
  assert.equal(restored.price, "80.00");
  assert.deepEqual(restored.flashReprice, { flashItemId: null, price: "80.00" });
  const reprice = {
    id: restored.id!,
    previousItemId: ib,
    previousPrice: "30.00",
    nextItemId: null,
    nextPrice: "80.00",
  };
  await assert.rejects(() => acceptCartReprice(db, u.userId, reprice));
  await assert.rejects(
    () => acceptCartReprice(db, v.userId, { ...reprice, nextPrice: "0.01" }),
    /价格/,
  );
  await assert.rejects(
    () => acceptCartReprice(db, v.userId, { ...reprice, previousPrice: "0.01" }),
    /价格/,
  );
  await acceptCartReprice(db, v.userId, reprice);
  const accepted = await checkout(v.userId);
  assert.equal(accepted.summary.payableAmount, "80");
  assert.equal(accepted.expected[0].flashItemId, null);
  assert.equal(
    (await rows("SELECT reserved FROM flash_sale_items WHERE id=?", [ib]))[0].reserved,
    0,
  );
  await pool.query("UPDATE flash_sale_sessions SET enabled=1 WHERE id=?", [session]);
  console.log(
    "Changed price, disabled sale, quantity limits: stale quoted cart cannot silently charge ordinary price",
  );
  // Two promotional items share the real refund ledger, no external calls.
  await writeCart(db, v.userId, [{ skuId: a, quantity: 1 }], "add");
  const paidPreview = await checkout(v.userId);
  const paidOrder = await placeOrder(db, v.userId, v.addressId, paidPreview.expected);
  const deny = async () => {
    throw Error("Unexpected external provider method");
  };
  const adapter: PaymentAdapter = {
    provider: "wechat_pay",
    create: async () => ({ kind: "qr", value: "weixin://wxpay/bizpayurl?fixture=1" }),
    query: async (merchantTradeNo) => ({ status: "waiting", merchantTradeNo }),
    close: async () => false,
    refund: async (input) => ({
      status: "pending",
      ...input,
      providerRefundId: "promo-cart-refund",
      refundedAt: null,
    }),
    queryRefund: deny,
    paymentNotice: deny,
  };
  await createOwnedPayment(db, v.userId, paidOrder, adapter);
  const attempt = (
    await rows("SELECT merchant_trade_no FROM payment_attempts WHERE order_id=?", [paidOrder])
  )[0];
  const paid: PaymentQueryResult = {
    status: "paid",
    merchantTradeNo: attempt.merchant_trade_no,
    transactionId: "promo-cart-paid",
    amountMinor: 8000,
    currency: "CNY",
    paidAt: new Date(),
  };
  await applyVerifiedPayment(db, "wechat_pay", paid);
  const refundId = await insert(
    "INSERT INTO after_sale_requests(order_id,user_id,kind,state,reason,amount) VALUES(?,?,'refund','refund_pending','Fixture',80)",
    [paidOrder, v.userId],
  );
  assert.equal(await startWholeOrderRefund(db, 1, refundId, () => adapter), "pending");
  const refund = (
    await rows("SELECT merchant_refund_no FROM payment_refunds WHERE order_id=?", [paidOrder])
  )[0];
  const success: RefundResult = {
    status: "succeeded",
    merchantRefundNo: refund.merchant_refund_no,
    merchantTradeNo: paid.merchantTradeNo,
    transactionId: paid.transactionId,
    providerRefundId: "promo-cart-refund",
    totalMinor: 8000,
    refundMinor: 8000,
    currency: "CNY",
    refundedAt: new Date(),
  };
  assert.deepEqual(
    await Promise.all([
      applyVerifiedRefund(db, "wechat_pay", success),
      applyVerifiedRefund(db, "wechat_pay", success),
    ]),
    ["succeeded", "succeeded"],
  );
  assert.deepEqual(
    (
      await rows("SELECT reserved FROM flash_sale_items WHERE id IN (?,?) ORDER BY id", [ia, ib])
    ).map((r) => r.reserved),
    [0, 0],
  );
  assert.deepEqual(
    (await rows("SELECT stocks FROM product_skus WHERE id IN (?,?) ORDER BY id", [a, b])).map(
      (r) => r.stocks,
    ),
    [8, 8],
  );
  console.log(
    "Two-promotion paid order, mock provider verified refund twice: all physical and promotional stock restored once",
  );
  await writeCart(db, u.userId, [{ skuId: last, quantity: 1 }], "add");
  const lastQuote = await checkout(u.userId);
  await writeCart(db, w.userId, [{ skuId: last, quantity: 1 }], "add");
  const otherQuote = await checkout(w.userId);
  const race = await Promise.allSettled([
    placeOrder(db, u.userId, u.addressId, lastQuote.expected),
    placeOrder(db, w.userId, w.addressId, otherQuote.expected),
  ]);
  assert.equal(race.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal((await rows("SELECT stocks FROM product_skus WHERE id=?", [last]))[0].stocks, 0);
  assert.equal(
    (await rows("SELECT reserved FROM flash_sale_items WHERE id=?", [il]))[0].reserved,
    1,
  );
  console.log("Concurrent carts on last unit: one winner, no stock or quota oversell");
  // Fresh timeout must not cancel; expired provider attempt must retain stock until
  // closure is confirmed. Late authenticated payment is a reconciliation incident.
  const winner = race.find(
    (x): x is PromiseFulfilledResult<number> => x.status === "fulfilled",
  )!.value;
  const winnerRow = (
    await rows("SELECT user_id,payable_amount FROM orders WHERE id=?", [winner])
  )[0];
  assert.equal(await cancelOrderSafely(db, winner, { timeout: true }, () => adapter), false);
  await createOwnedPayment(db, winnerRow.user_id, winner, adapter);
  const winnerAttempt = (
    await rows("SELECT merchant_trade_no FROM payment_attempts WHERE order_id=?", [winner])
  )[0];
  await pool.query("UPDATE orders SET created_at='2000-01-01 00:00:00' WHERE id=?", [winner]);
  assert.equal(await cancelOrderSafely(db, winner, { timeout: true }, () => adapter), false);
  assert.equal((await rows("SELECT stocks FROM product_skus WHERE id=?", [last]))[0].stocks, 0);
  assert.equal(
    (await rows("SELECT reserved FROM flash_sale_items WHERE id=?", [il]))[0].reserved,
    1,
  );
  // The first failed closure holds a short lease; move only fixture lease to the past.
  await pool.query(
    "UPDATE payment_attempts SET lease_until='2000-01-01 00:00:00' WHERE order_id=?",
    [winner],
  );
  assert.equal(
    await cancelOrderSafely(db, winner, { timeout: true }, () => ({
      ...adapter,
      close: async () => true,
    })),
    true,
  );
  assert.equal(await cancelOrderSafely(db, winner, { timeout: true }, () => adapter), false);
  assert.equal((await rows("SELECT stocks FROM product_skus WHERE id=?", [last]))[0].stocks, 1);
  assert.equal(
    (await rows("SELECT reserved FROM flash_sale_items WHERE id=?", [il]))[0].reserved,
    0,
  );
  const late = {
    status: "paid" as const,
    merchantTradeNo: winnerAttempt.merchant_trade_no,
    transactionId: "late-promo-verification",
    amountMinor: Math.round(Number(winnerRow.payable_amount) * 100),
    currency: "CNY" as const,
    paidAt: new Date(),
  };
  assert.equal(await applyVerifiedPayment(db, "wechat_pay", late), "review");
  assert.equal(
    (await rows("SELECT status FROM orders WHERE id=?", [winner]))[0].status,
    "canceled",
  );
  assert.equal((await rows("SELECT stocks FROM product_skus WHERE id=?", [last]))[0].stocks, 1);
  console.log(
    "Timeout refused early; ambiguous provider retains stock/quota; confirmed closure restores once, late payment enters review",
  );
} finally {
  await closeDatabase();
}
