import type { Order } from "@/types/order";
import type { orderEvents } from "@/lib/schema";
import dayjs from "dayjs";
import styles from "./styles.module.css";

export default function ExpressTimeline({
  order,
  events,
}: {
  order: Order;
  events?: typeof orderEvents.$inferSelect | null;
}) {
  const progress = [
    ["订单创建", order.createdAt],
    ["支付成功", events?.paymentAt ?? order.paymentTime],
    ["配货完成", events?.packingAt],
    ["已交接快递", events?.shippedAt],
    ["客户确认收货", events?.completedAt],
    ["订单取消", events?.canceledAt],
  ] as const;
  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <span>快递公司：{order.expressCompany || "尚未发货"}</span>
        <span>运单号：{order.expressNumber || "暂无"}</span>
      </div>
      <div className={styles.timeline}>
        {progress
          .filter(([, time]) => !!time)
          .reverse()
          .map(([label, time]) => (
            <div className={styles.time_node} key={label}>
              {label} · {dayjs(time).format("YYYY-MM-DD HH:mm:ss")}
            </div>
          ))}
        <p className="mt-3 text-xs text-neutral-500">
          仅展示商城实际订单进度。承运商的详细轨迹尚未接入，请使用实际运单号查询。
        </p>
      </div>
    </div>
  );
}
