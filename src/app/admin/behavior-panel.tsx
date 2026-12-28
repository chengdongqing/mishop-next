import { readBehaviorReport } from "@/modules/admin/behavior-report";
import BehaviorPanelView from "./behavior-panel-view";
import type { OverviewSelection } from "@/modules/admin/overview-contract";
export default async function BehaviorPanel({
  customer,
  selection,
}: {
  customer?: number;
  selection?: OverviewSelection;
}) {
  const report = await readBehaviorReport(customer, 1, selection);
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
      selection={selection}
      initialReport={report}
      initialUpdatedAt={time}
    />
  );
}
