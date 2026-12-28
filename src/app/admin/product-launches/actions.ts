"use server";
import { publishRealtime } from "@/infrastructure/realtime";
import { findLaunchProducts, saveLaunchAdmin } from "@/modules/product-launch/admin";
import { revalidatePath } from "next/cache";
export async function searchLaunchProducts(keyword: string) {
  return findLaunchProducts(keyword);
}
export async function saveProductLaunch(raw: unknown) {
  const result = await saveLaunchAdmin(raw);
  if (result.ok) {
    revalidatePath("/admin/product-launches");
    await publishRealtime({ topic: "storefront" });
  }
  return result;
}
