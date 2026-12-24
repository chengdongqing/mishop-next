"use server";
import { saveTaxonomy } from "@/modules/admin/taxonomy";
import { revalidatePath } from "next/cache";
export async function updateTaxonomy(input: unknown) {
  const result = await saveTaxonomy(input);
  if (result.ok) {
    revalidatePath("/admin/categories");
    revalidatePath("/admin/products");
    revalidatePath("/admin/products/[id]", "page");
    revalidatePath("/admin/home");
    revalidatePath("/(shop)", "layout");
  }
  return result;
}
