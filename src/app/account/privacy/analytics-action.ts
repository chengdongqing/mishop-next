"use server";
import { setAnalyticsConsent } from "@/modules/analytics/behavior";
import { revalidatePath } from "next/cache";
export async function updateAnalyticsPreference(enabled: boolean) {
  const success = await setAnalyticsConsent(enabled);
  if (success) {
    revalidatePath("/account", "layout");
    revalidatePath("/(shop)", "layout");
  }
  return success;
}
