"use server";
import { revalidateProductPresentation } from "@/modules/storefront/product-revalidation";
import { contentCacheTags, expirePublicTags } from "@/modules/storefront/public-cache";
import { saveContent } from "@/modules/admin/content";
import { revalidatePath } from "next/cache";
export async function updateContent(input: unknown) {
  const result = await saveContent(input);
  if (result.ok) {
    const kind = input && typeof input === "object" && "kind" in input ? input.kind : undefined;
    expirePublicTags(contentCacheTags(kind));
    revalidatePath("/admin/home");
    revalidatePath("/admin/videos");
    revalidatePath("/(shop)", "layout");
    revalidatePath("/[locale]", "page");
    // Product presentation HTML embeds the shared navigation configuration.
    if (kind === "nav") revalidateProductPresentation();
    if (kind === "video") revalidatePath("/[locale]/videos", "page");
    revalidatePath("/");
    revalidatePath("/videos");
  }
  return result;
}
