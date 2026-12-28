"use server";
import { publishRealtime } from "@/infrastructure/realtime";
import { PUBLIC_TAGS, expirePublicTags } from "@/modules/storefront/public-cache";
import { saveTaxonomy } from "@/modules/admin/taxonomy";
import { revalidatePath } from "next/cache";
export async function updateTaxonomy(input: unknown) {
  const result = await saveTaxonomy(input);
  if (result.ok) {
    expirePublicTags([PUBLIC_TAGS.hero]);
    revalidatePath("/admin/categories");
    revalidatePath("/admin/products");
    revalidatePath("/admin/products/[id]", "page");
    revalidatePath("/admin/home");
    revalidatePath("/(shop)", "layout");
    revalidatePath("/[locale]", "page");
    revalidatePath("/[locale]/category/[id]", "page");
    await Promise.all([
      publishRealtime({ topic: "storefront" }),
      publishRealtime({ topic: "overview" }),
    ]);
  }
  return result;
}
