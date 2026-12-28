import { getDatabase } from "@/infrastructure/database";
import type { RowDataPacket } from "mysql2/promise";
import { resolveOverviewSelection, overviewWindow, type SalesPeriod } from "./overview-contract";
export async function readOverviewClock() {
  const [rows] = await getDatabase().$client.query<RowDataPacket[]>(
    "SELECT date_format(current_date,'%Y-%m-%d') AS today,hour(now()) AS hour",
  );
  return { today: String(rows[0].today), hour: Number(rows[0].hour) };
}
export async function readOverviewWindow(period: SalesPeriod, date?: string, endDate?: string) {
  const clock = await readOverviewClock();
  const selection = resolveOverviewSelection(period, date, clock.today, endDate);
  return { ...overviewWindow(selection), ...clock, selection };
}
