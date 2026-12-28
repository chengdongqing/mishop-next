"use server";
import { publishRealtime } from "@/infrastructure/realtime";
import { revalidatePath } from "next/cache";
import { changeAfterSale, requestAfterSale, requestAdminAfterSale } from "./service";
async function refresh() {
  revalidatePath("/orders", "layout");
  revalidatePath("/admin/after-sales");
  revalidatePath("/admin/orders", "layout");
  await publishRealtime({ topic: "overview" });
}
export async function submitAfterSale(input: unknown) {
  const result = await requestAfterSale(input);
  if (result.ok) await refresh();
  return result;
}
export async function operateAfterSale(input: unknown) {
  const result = await changeAfterSale(input);
  if (result.ok) await refresh();
  return result;
}
export async function submitAdminAfterSale(input: unknown) {
  const result = await requestAdminAfterSale(input);
  if (result.ok) await refresh();
  return result;
}
