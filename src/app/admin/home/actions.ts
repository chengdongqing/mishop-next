"use server";
import { publishRealtime } from "@/infrastructure/realtime";
import { revalidateProductPresentation } from "@/modules/storefront/product-revalidation";
import { contentCacheTags, expirePublicTags } from "@/modules/storefront/public-cache";
import { saveContent, searchBannerProducts, searchHomeProducts } from "@/modules/admin/content";
import { revalidatePath } from "next/cache";
export async function updateContent(input: unknown) {
  const result = await saveContent(input);
  if (result.ok) {
    const rawKind = input && typeof input === "object" && "kind" in input ? input.kind : undefined;
    const kind =
      rawKind === "layoutOrder" && input && typeof input === "object" && "resource" in input
        ? input.resource
        : rawKind;
    expirePublicTags(contentCacheTags(kind));
    revalidatePath("/admin/home");
    revalidatePath("/admin/videos");
    revalidatePath("/(shop)", "layout");
    revalidatePath("/[locale]", "page");
    // Product presentation HTML embeds the shared navigation configuration.
    if (kind === "nav" || kind === "navDraft") {
      revalidateProductPresentation();
      revalidatePath("/[locale]/category/[id]", "page");
      revalidatePath("/[locale]/videos", "page");
    }
    if (kind === "video") revalidatePath("/[locale]/videos", "page");
    revalidatePath("/");
    await publishRealtime({ topic: "storefront" });
  }
  return result;
}

export async function findBannerProducts(query: unknown) {
  return searchBannerProducts(query);
}

export async function findHomeProducts(query: unknown) {
  return searchHomeProducts(query);
}
