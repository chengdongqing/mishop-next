"use server";
import {
  readOrderQueue,
  readOrderOverview,
  readOverview,
  readUserOverview,
} from "@/modules/admin/overview";
export async function loadOrderQueue() {
  return readOrderQueue();
}
import { isDateKey, type OverviewSelection } from "@/modules/admin/overview-contract";
function checkSelection(selection: OverviewSelection) {
  if (
    !selection ||
    !isDateKey(selection.date) ||
    !["day", "month", "year", "range"].includes(selection.period) ||
    (selection.period === "range" && !isDateKey(selection.endDate))
  )
    throw Error("Invalid sales period");
  return selection;
}
export async function loadOrderPeriod(selection: OverviewSelection) {
  const { period, date, endDate } = checkSelection(selection);
  return readOrderOverview(period, false, date, endDate);
}
export async function loadProducts() {
  return readOverview();
}
export async function loadUsers(selection: OverviewSelection) {
  const { period, date, endDate } = checkSelection(selection);
  return readUserOverview(period, date, endDate);
}
