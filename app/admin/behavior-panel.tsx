import { readBehaviorReport } from "@/modules/admin/behavior-report";
import BehaviorPanelView from "./behavior-panel-view";
export default async function BehaviorPanel({ customer }: { customer?: number }) {
  const report = await readBehaviorReport(customer);
  const time = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date());
  return (
    <BehaviorPanelView
      key={customer ?? "all"}
      customer={customer}
      initialReport={report}
      initialUpdatedAt={time}
    />
  );
}
