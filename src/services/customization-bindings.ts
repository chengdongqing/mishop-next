"use server";
import { publishRealtime } from "@/infrastructure/realtime";
import {
  BindingError,
  isCustomizationSchemaMissing,
} from "@/modules/customization/product-binding-errors";
import { revalidatePath } from "next/cache";
import { isEmptyPresentation } from "@/modules/customization/product-presentation-model";
import {
  customizationDraftPath,
  listDesignOptions,
  readDraftArtworkDetails,
  readCustomizationDraft,
  listCustomizationProducts,
  saveCustomizationDraft,
  setNativePreviewPublication,
} from "@/modules/customization/product-binding";
import type { SaveProductCustomization } from "@/modules/customization/product-binding-model";
import { deleteCustomizationDraft } from "@/modules/customization/product-binding-delete";
export async function findCustomizationDesignOptions(query: string) {
  if (typeof query !== "string") return [];
  return listDesignOptions(query);
}
export async function listAvailableCustomizationProducts(page: number, query: string) {
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000 || typeof query !== "string")
    return { ok: false as const };
  try {
    const result = await listCustomizationProducts(page, query, "available");
    return { ok: true as const, ...result };
  } catch {
    return { ok: false as const };
  }
}
export async function openCustomizationProductDraft(productId: number) {
  if (!Number.isSafeInteger(productId) || productId <= 0) return { ok: false as const };
  try {
    const draft = await readCustomizationDraft(productId);
    return draft.editable &&
      draft.revision === 0 &&
      draft.presentationAvailable &&
      !draft.designs.length &&
      isEmptyPresentation(draft.presentation) &&
      !draft.presentation.galleryOrder?.length
      ? { ok: true as const, draft }
      : { ok: false as const };
  } catch {
    return { ok: false as const };
  }
}
export async function readCustomizationDraftArtworkDetails(
  productId: number,
  artworkIds: number[],
) {
  try {
    return {
      ok: true as const,
      artworks: await readDraftArtworkDetails({ productId, artworkIds }),
    };
  } catch {
    return { ok: false as const };
  }
}
export async function saveProductCustomization(input: SaveProductCustomization) {
  try {
    const revision = await saveCustomizationDraft(input);
    revalidatePath(customizationDraftPath);
    revalidatePath(customizationDraftPath + "/" + input.productId);
    return { ok: true as const, revision };
  } catch (error) {
    return {
      ok: false as const,
      message:
        error instanceof BindingError
          ? error.message
          : isCustomizationSchemaMissing(error)
            ? "定制数据表尚未初始化，请先部署数据库迁移"
            : "保存失败，请重试",
    };
  }
}

export async function publishProductCustomization(
  productId: number,
  revision: number,
  publish: boolean,
) {
  try {
    const next = await setNativePreviewPublication(productId, revision, publish);
    revalidatePath(customizationDraftPath);
    revalidatePath(customizationDraftPath + "/" + productId);
    revalidatePath("/products/" + productId + "/buy");
    await publishRealtime({ topic: "storefront" });
    return { ok: true as const, revision: next };
  } catch (error) {
    return {
      ok: false as const,
      message:
        error instanceof BindingError
          ? error.message
          : isCustomizationSchemaMissing(error)
            ? "定制数据表尚未初始化"
            : "操作失败，请重试",
    };
  }
}

export async function deleteProductCustomization(productId: number, revision: number) {
  try {
    await deleteCustomizationDraft(productId, revision);
    revalidatePath(customizationDraftPath);
    revalidatePath(customizationDraftPath + "/" + productId);
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false as const,
      message:
        error instanceof BindingError
          ? error.message
          : isCustomizationSchemaMissing(error)
            ? "定制数据表尚未初始化"
            : "删除失败，请重试",
    };
  }
}

/** Explicit selection of a real host catalog image; never takes arbitrary URLs. */
export async function importCustomizationCatalogMockup(productId: number, source: string) {
  const { importCatalogMockup, CatalogMockupNetworkError } =
    await import("@/modules/customization/catalog-mockup-import");
  try {
    return { ok: true as const, image: await importCatalogMockup(productId, source) };
  } catch (error) {
    return { ok: false as const, browserFallback: error instanceof CatalogMockupNetworkError };
  }
}
