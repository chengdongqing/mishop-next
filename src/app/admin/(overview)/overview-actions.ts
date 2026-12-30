"use server";
import {
  readAccountSnapshot,
  readOrderQueue,
  readOrderOverview,
  readOverview,
  readProductSales,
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

export async function loadProductSales(selection: OverviewSelection) {
  return readProductSales(checkSelection(selection));
}

export async function loadAccounts() {
  return readAccountSnapshot();
}

import { readItemReport } from "@/modules/admin/product-overview";
export async function loadItemReport(id: number, selection?: OverviewSelection) {
  return readItemReport(id, selection ? checkSelection(selection) : undefined);
}

import { readProductSearchTrend } from "@/modules/admin/search-trend";
export async function loadProductSearchTrend(selection: OverviewSelection) {
  return readProductSearchTrend(checkSelection(selection));
}
