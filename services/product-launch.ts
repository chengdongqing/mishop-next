"use server";
import { getDatabase } from "@/infrastructure/database";
import { cachedLaunchCards } from "@/modules/product-launch/read";
export async function listProductLaunches() {
  return cachedLaunchCards(getDatabase());
}
