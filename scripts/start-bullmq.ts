import { purgeExpiredDeviceSessions } from "@/modules/auth/device-sessions";
import { closeAuthCache } from "@/modules/auth/session-cache";
import { purgeOldBehavior } from "@/modules/analytics/retention";
import { startOrderWorker } from "@/jobs/workers/order";
import { closeDatabase } from "@/infrastructure/database";
import { closeRedis } from "@/infrastructure/redis";
import { loadEnvironment, onShutdown } from "./runtime";

loadEnvironment();
const stopOrderWorker = startOrderWorker();
let activeRetention: Promise<void> | undefined;

function runRetention() {
  activeRetention ??= Promise.all([
    purgeOldBehavior().catch(() => console.warn("行为记录清理失败")),
    purgeExpiredDeviceSessions().catch(() => console.warn("登录设备过期清理失败")),
  ]).then(() => {
    activeRetention = undefined;
  });
}

runRetention();
const retention = setInterval(runRetention, 24 * 60 * 60 * 1000).unref();
onShutdown(async () => {
  clearInterval(retention);
  try {
    await stopOrderWorker();
  } finally {
    // Retention shares these connections with the worker.
    await activeRetention;
    closeRedis();
    await Promise.all([closeAuthCache(), closeDatabase()]);
  }
});
