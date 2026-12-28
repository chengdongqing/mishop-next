"use server";
import { publishRealtime } from "@/infrastructure/realtime";
import {
  saveFlashAdmin,
  readFlashProductSearch,
  readFlashSkuSearch,
  readFlashSelection,
  toggleFlashAdmin,
} from "@/modules/flash-sale/admin";
import { revalidatePath } from "next/cache";
export async function saveFlashActivity(input: unknown) {
  const result = await saveFlashAdmin(input);
  if (result.ok) {
    revalidatePath("/admin/flash-sales");
    await publishRealtime({ topic: "storefront" });
  }
  return result;
}

export async function findFlashProducts(q: unknown, page: unknown) {
  return readFlashProductSearch(q, page);
}
export async function findFlashSkus(productId: unknown, q: unknown, page: unknown) {
  return readFlashSkuSearch(productId, q, page);
}
export async function refreshFlashSkus(ids: unknown) {
  return readFlashSelection(ids);
}
export async function toggleFlashActivity(id: unknown, expected: unknown) {
  const result = await toggleFlashAdmin(id, expected);
  if (result.ok) {
    revalidatePath("/admin/flash-sales");
    await publishRealtime({ topic: "storefront" });
  }
  return result;
}
