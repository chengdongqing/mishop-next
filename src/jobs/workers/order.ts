import { cleanupEffectPreviews } from "@/modules/customization/effect-preview-cleanup";
import { cleanupBuyerUploads } from "@/modules/customization/buyer-upload-cleanup";
import { reconcilePendingRefunds } from "@/modules/payments/refunds";
import { cancelOrderSafely } from "@/modules/payments/service";
import { OrderStatus } from "@/enums/order";
import { getDatabase } from "@/infrastructure/database";
import { paymentTimeoutMinutes, redisUrl } from "@/infrastructure/config";
import { orderQueueName } from "@/jobs/queues/order";
import { orders } from "@/lib/schema";
import { Worker } from "bullmq";

import { expiryPageSize, nextExpiryCursor } from "./expiry-sweep";
import { and, eq, gt, lte } from "drizzle-orm";

export function startOrderWorker() {
  const minutes = paymentTimeoutMinutes();
  const url = redisUrl();
  const db = getDatabase();
  let stopping = false;
  let timer: NodeJS.Timeout | undefined;
  let active: Promise<void> | undefined;
  let expiryCursor = 0;
  const worker = new Worker(
    orderQueueName,
    async (job) => {
      if (job.name === "cancelOrder") {
        await cancelOrderSafely(db, job.data.orderId, { timeout: true });
      }
    },
    {
      connection: {
        url,
      },
    },
  );

  worker.on("error", (error) => console.error("订单 Worker 异常", error.message));
  worker.on("ready", () => console.log("订单 Worker 已就绪"));
  worker.on("completed", (job) => {
    console.log(`✅ Job ${job.id} completed`);
  });

  worker.on("failed", (job, err) => {
    console.error(`❌ Job ${job?.id} failed:`, err);
  });

  // 即使延迟任务入队失败，已提交的订单也能被补查。
  async function reconcileExpiredOrders() {
    try {
      try {
        await reconcilePendingRefunds(db);
      } catch {
        console.error("退款补查失败，继续处理超时订单");
      }
      if (stopping) return;
      try {
        await cleanupBuyerUploads();
      } catch {
        console.error("买家临时上传清理失败");
      }
      if (stopping) return;
      try {
        await cleanupEffectPreviews();
      } catch {
        console.error("临时定制效果图清理失败");
      }
      if (stopping) return;
      const cutoff = new Date(Date.now() - minutes * 60000);
      const expired = await db
        .select({ id: orders.id })
        .from(orders)
        .where(
          and(
            eq(orders.status, OrderStatus.PENDING_PAYMENT),
            lte(orders.createdAt, cutoff),
            gt(orders.id, expiryCursor),
          ),
        )
        .orderBy(orders.id)
        .limit(expiryPageSize);
      for (const { id } of expired) {
        if (stopping) break;
        expiryCursor = id;
        try {
          await cancelOrderSafely(db, id, { timeout: true });
        } catch (error) {
          console.error("订单补查失败", id, error);
        }
      }
      // Continue past blocked/ambiguous provider orders; after reaching the tail
      // wrap to retry those earlier orders on the next bounded batch.
      expiryCursor = nextExpiryCursor(expired, expiryCursor, stopping);
    } catch (error) {
      console.error("超时订单查询失败", error);
    } finally {
      if (!stopping)
        timer = setTimeout(() => {
          active = reconcileExpiredOrders();
        }, 60000).unref();
    }
  }
  active = reconcileExpiredOrders();
  return async () => {
    stopping = true;
    clearTimeout(timer);
    try {
      await worker.close();
    } finally {
      await active;
    }
  };
}
