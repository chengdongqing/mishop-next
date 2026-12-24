"use server";
import { readBehaviorReport } from "@/modules/admin/behavior-report";
export async function refreshBehaviorReport(customer?: number, page = 1) {
  if (customer !== undefined && (!Number.isSafeInteger(customer) || customer <= 0))
    throw Error("客户编号无效");
  if (!Number.isSafeInteger(page) || page < 1) throw Error("页码无效");
  return readBehaviorReport(customer, page);
}
