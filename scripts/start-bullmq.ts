import { purgeExpiredDeviceSessions } from "@/modules/auth/device-sessions";
import { purgeOldBehavior } from "@/modules/analytics/retention";
import { startOrderWorker } from "@/jobs/workers/order";
import { loadEnvironment, onShutdown } from "./runtime";
loadEnvironment();
onShutdown(startOrderWorker());
const purge = () => {
  void purgeOldBehavior().catch(() => console.warn("行为记录清理失败"));
  void purgeExpiredDeviceSessions().catch(() => console.warn("登录设备过期清理失败"));
};
purge();
const retention = setInterval(purge, 24 * 60 * 60 * 1000);
retention.unref();
onShutdown(async () => {
  clearInterval(retention);
});
