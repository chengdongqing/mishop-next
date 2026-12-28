"use server";
import { publishRealtime } from "@/infrastructure/realtime";
import { revalidateProductReviews } from "@/modules/storefront/product-revalidation";
import { revalidatePath } from "next/cache";
import { moderateReview } from "@/modules/admin/reviews";
export async function reviewVisibility(input: unknown) {
  const result = await moderateReview(input);
  if (result.ok) {
    revalidateProductReviews();
    revalidatePath("/admin/reviews");
    revalidatePath("/products/[id]/reviews", "page");
    revalidatePath("/(shop)", "layout");
    await publishRealtime({ topic: "storefront" });
  }
  return result;
}
