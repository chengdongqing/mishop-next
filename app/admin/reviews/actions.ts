"use server";
import { revalidatePath } from "next/cache";
import { moderateReview } from "@/modules/admin/reviews";
export async function reviewVisibility(input: unknown) {
  const result = await moderateReview(input);
  if (result.ok) {
    revalidatePath("/admin/reviews");
    revalidatePath("/products/[id]/reviews", "page");
    revalidatePath("/(shop)", "layout");
  }
  return result;
}
