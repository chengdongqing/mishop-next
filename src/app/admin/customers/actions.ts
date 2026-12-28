"use server";
import { publishRealtime } from "@/infrastructure/realtime";
import { readCustomerPresence } from "@/modules/admin/customer-presence";
import { changeCustomerStatus, revokeCustomerSessions } from "@/modules/admin/customer-status";
import { revalidatePath } from "next/cache";
export async function updateCustomerStatus(input: unknown) {
  const result = await changeCustomerStatus(input);
  if (result.ok) {
    revalidatePath("/admin/customers");
    revalidatePath("/admin/customers/[id]", "page");
    await publishRealtime({ topic: "overview" });
  }
  return result;
}

export async function refreshCustomerPresence(ids: number[]) {
  if (!Array.isArray(ids)) throw Error("客户列表无效");
  return readCustomerPresence(ids);
}

export async function forceCustomerLogout(input: unknown) {
  const result = await revokeCustomerSessions(input);
  if (result.ok) {
    revalidatePath("/admin/customers");
    revalidatePath("/admin/customers/[id]", "page");
    await publishRealtime({ topic: "overview" });
  }
  return result;
}
