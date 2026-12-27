import { it, expect, vi } from "vite-plus/test";
import mysql, { type RowDataPacket } from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "@/lib/schema";
import { eq } from "drizzle-orm";
import { applyVerifiedPayment, createOwnedPayment, finalizeOrderCancellation } from "./repository";
import { applyVerifiedRefund, startWholeOrderRefund } from "./refunds";
import { cancelOrderSafely, refreshOwnedPayment } from "./service";
import { simulateOwnedOrderPayment } from "./simulation";
import { paymentAttempts, paymentRefunds } from "./schema";
import type { PaymentAdapter, PaymentQueryResult, RefundResult } from "./protocol";
const url = process.env.EMPTY_CHECKOUT_DATABASE_URL;
it.skipIf(process.env.MISHOP_PAYMENT_LEDGER_DB_TEST !== "1" || !url)(
  "isolated MySQL ledger: signed-proof boundary, duplicates, lock and refund stock",
  async () => {
    const target = new URL(url!);
    if (
      target.protocol !== "mysql:" ||
      target.hostname !== "127.0.0.1" ||
      target.pathname !== "/mishop_test" ||
      !target.port ||
      target.port === "3306"
    )
      throw Error("isolated fixture required");
    const pool = mysql.createPool({ uri: url!, connectionLimit: 4 });
    const db = drizzle({ client: pool, schema, mode: "default" });
    try {
      const [sentinel] = await pool.query<RowDataPacket[]>("SELECT name FROM users WHERE id=1");
      expect(sentinel[0]?.name).toBe("合成管理员");
      const [ledger] = await pool.query<RowDataPacket[]>(
        "SELECT count(*) AS n FROM payment_attempts",
      );
      expect(ledger[0].n).toBe(0);
      for (const id of [7101, 7102, 7103, 7104, 7105]) {
        await pool.query(
          "INSERT INTO orders(id,order_number,user_id,products_count,products_amount,shipping_fee,discount_amount,payable_amount,recipient_name,recipient_phone,recipient_address,status) VALUES(?,?,1,1,7.25,0,0,7.25,'Fixture','0','Fixture address','pending_payment')",
          [id, `PAYMENT-FIXTURE-${id}`],
        );
        await pool.query(
          "INSERT INTO order_items(order_id,product_id,product_name,sku_id,sku_name,picture_url,price,quantity,subtotal) VALUES (?,101,'Fixture',1001,'Fixture','',7.25,1,7.25)",
          [id],
        );
        await pool.query("INSERT INTO order_events(order_id,user_id) VALUES(?,1)", [id]);
      }
      const denied = async () => {
        throw Error("offline");
      };
      const adapter: PaymentAdapter = {
        provider: "wechat_pay",
        create: vi.fn(async () => ({
          kind: "qr" as const,
          value: "weixin://wxpay/bizpayurl?fixture=1",
        })),
        query: async (merchantTradeNo) => ({ status: "waiting", merchantTradeNo }),
        close: vi.fn(async () => false),
        refund: async (input) => ({
          status: "pending",
          ...input,
          providerRefundId: "fixture-refund",
          refundedAt: null,
        }),
        queryRefund: denied,
        paymentNotice: denied,
      };
      await expect(createOwnedPayment(db, 2, 7101, adapter)).rejects.toThrow();
      await createOwnedPayment(db, 1, 7101, adapter);
      await createOwnedPayment(db, 1, 7101, adapter);
      expect(adapter.create).toHaveBeenCalledTimes(1);
      await expect(
        createOwnedPayment(db, 1, 7101, { ...adapter, provider: "alipay" }),
      ).rejects.toThrow();
      const [attempt] = await db
        .select()
        .from(paymentAttempts)
        .where(eq(paymentAttempts.orderId, 7101));
      const paid: PaymentQueryResult = {
        status: "paid",
        merchantTradeNo: attempt.merchantTradeNo,
        transactionId: "fixture-trans-1",
        amountMinor: 725,
        currency: "CNY",
        paidAt: new Date(),
      };
      await expect(
        applyVerifiedPayment(db, "wechat_pay", { ...paid, amountMinor: 726 }),
      ).rejects.toThrow();
      await expect(applyVerifiedPayment(db, "alipay", paid)).rejects.toThrow();
      expect(await finalizeOrderCancellation(db, 7101, { userId: 1 })).toBe(false);
      expect(await cancelOrderSafely(db, 7101, { userId: 1 }, () => adapter)).toBe(false);
      const notice = { notificationId: "synthetic-event-1", result: paid };
      const simultaneous = await Promise.all([
        applyVerifiedPayment(db, "wechat_pay", paid, notice),
        applyVerifiedPayment(db, "wechat_pay", paid, notice),
      ]);
      expect(simultaneous.sort()).toEqual(["duplicate", "paid"]);
      const [order] = await db
        .select({ status: schema.orders.status, reference: schema.orders.paymentOrderNumber })
        .from(schema.orders)
        .where(eq(schema.orders.id, 7101));
      expect(order).toMatchObject({ status: "pending_packing", reference: "fixture-trans-1" });
      await pool.query(
        "INSERT INTO after_sale_requests(order_id,user_id,kind,state,reason,amount) VALUES(7101,1,'refund','refund_pending','Fixture request',7.25)",
      );
      const [request] = await db
        .select()
        .from(schema.afterSaleRequests)
        .where(eq(schema.afterSaleRequests.orderId, 7101));
      expect(await startWholeOrderRefund(db, 1, request.id, () => adapter)).toBe("pending");
      const [refund] = await db
        .select()
        .from(paymentRefunds)
        .where(eq(paymentRefunds.orderId, 7101));
      const success: RefundResult = {
        status: "succeeded",
        merchantRefundNo: refund.merchantRefundNo,
        merchantTradeNo: paid.merchantTradeNo,
        transactionId: paid.transactionId,
        providerRefundId: "fixture-refund",
        totalMinor: 725,
        refundMinor: 725,
        currency: "CNY",
        refundedAt: new Date(),
      };
      await expect(
        applyVerifiedRefund(db, "wechat_pay", { ...success, refundMinor: 724 }),
      ).rejects.toThrow();
      const [before] = await db
        .select({ stocks: schema.productSkus.stocks })
        .from(schema.productSkus)
        .where(eq(schema.productSkus.id, 1001));
      const refundNotice = { notificationId: "fixture-refund-event", result: success };
      expect(
        await Promise.all([
          applyVerifiedRefund(db, "wechat_pay", success, refundNotice),
          applyVerifiedRefund(db, "wechat_pay", success, refundNotice),
        ]),
      ).toEqual(["succeeded", "succeeded"]);
      const [after] = await db
        .select({ stocks: schema.productSkus.stocks })
        .from(schema.productSkus)
        .where(eq(schema.productSkus.id, 1001));
      expect(after.stocks).toBe(before.stocks! + 1);
      expect(
        (
          await db
            .select({ status: schema.orders.status })
            .from(schema.orders)
            .where(eq(schema.orders.id, 7101))
        )[0].status,
      ).toBe("refunded");
      expect(await refreshOwnedPayment(db, 1, 7101, () => adapter)).toEqual({ status: "closed" });
      await createOwnedPayment(db, 1, 7102, adapter);
      const [attempt2] = await db
        .select()
        .from(paymentAttempts)
        .where(eq(paymentAttempts.orderId, 7102));
      expect(
        await cancelOrderSafely(db, 7102, { userId: 1 }, () => ({
          ...adapter,
          close: async () => true,
        })),
      ).toBe(true);
      const [closedAttempt] = await db
        .select()
        .from(paymentAttempts)
        .where(eq(paymentAttempts.id, attempt2.id));
      expect(closedAttempt).toMatchObject({ state: "closed", activeOrderId: null });
      expect(await refreshOwnedPayment(db, 1, 7102, () => adapter)).toEqual({ status: "closed" });
      expect(
        await applyVerifiedPayment(db, "wechat_pay", {
          ...paid,
          merchantTradeNo: attempt2.merchantTradeNo,
          transactionId: "late-fixture",
        }),
      ).toBe("review");
      expect(
        (
          await db
            .select({ status: schema.orders.status })
            .from(schema.orders)
            .where(eq(schema.orders.id, 7102))
        )[0].status,
      ).toBe("canceled");
      expect(await refreshOwnedPayment(db, 1, 7102, () => adapter)).toEqual({ status: "review" });
      await expect(refreshOwnedPayment(db, 2, 7102, () => adapter)).rejects.toThrow();
      await expect(
        createOwnedPayment(db, 1, 7103, { ...adapter, create: denied }),
      ).rejects.toThrow();
      expect(await finalizeOrderCancellation(db, 7103, { userId: 1 })).toBe(false);
      if (process.env.MISHOP_PAYMENT_SIMULATION_TEST === "1") {
        await expect(simulateOwnedOrderPayment(db, 1, 7103, "wechat_pay")).rejects.toThrow();
        await expect(simulateOwnedOrderPayment(db, 2, 7104, "wechat_pay")).rejects.toThrow();
        expect(
          await Promise.all([
            simulateOwnedOrderPayment(db, 1, 7104, "wechat_pay"),
            simulateOwnedOrderPayment(db, 1, 7104, "wechat_pay"),
          ]),
        ).toEqual([{ status: "simulated" }, { status: "simulated" }]);
        await expect(simulateOwnedOrderPayment(db, 1, 7104, "alipay")).rejects.toThrow();
        const simRows = await db
          .select()
          .from(paymentAttempts)
          .where(eq(paymentAttempts.orderId, 7104));
        expect(simRows).toHaveLength(1);
        expect(simRows[0]).toMatchObject({
          state: "simulated",
          amountMinor: 725,
          verifiedAt: null,
          providerTransactionId: null,
          paidAt: null,
        });
        expect(simRows[0].merchantTradeNo).toMatch(/^SIMULATED-/);
        await expect(
          applyVerifiedPayment(db, "wechat_pay", {
            ...paid,
            merchantTradeNo: simRows[0].merchantTradeNo,
            transactionId: "forged",
          }),
        ).rejects.toThrow();
        await pool.query(
          "INSERT INTO after_sale_requests(order_id,user_id,kind,state,reason,amount) VALUES(7104,1,'refund','refund_pending','Fixture simulated request',7.25)",
        );
        const [simRequest] = await db
          .select()
          .from(schema.afterSaleRequests)
          .where(eq(schema.afterSaleRequests.orderId, 7104));
        const forbiddenProvider = vi.fn(() => adapter);
        await expect(
          startWholeOrderRefund(db, 1, simRequest.id, forbiddenProvider),
        ).rejects.toThrow();
        expect(forbiddenProvider).not.toHaveBeenCalled();
        expect(await simulateOwnedOrderPayment(db, 1, 7105, "alipay")).toEqual({
          status: "simulated",
        });
        const [ali] = await db
          .select()
          .from(paymentAttempts)
          .where(eq(paymentAttempts.orderId, 7105));
        expect(ali).toMatchObject({
          provider: "alipay",
          state: "simulated",
          amountMinor: 725,
          verifiedAt: null,
          providerTransactionId: null,
          paidAt: null,
        });
      }
    } finally {
      await pool.end();
    }
  },
  30000,
);
