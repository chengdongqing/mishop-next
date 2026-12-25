"use server";
import {
  BindingError,
  isCustomizationSchemaMissing,
} from "@/modules/customization/product-binding-errors";
import { revalidatePath } from "next/cache";
import {
  customizationDraftPath,
  listDesignOptions,
  saveCustomizationDraft,
  setNativePreviewPublication,
} from "@/modules/customization/product-binding";
import type { SaveProductCustomization } from "@/modules/customization/product-binding-model";
export async function findDesignOptions(query: string) {
  if (typeof query !== "string") return [];
  return listDesignOptions(query);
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
    revalidatePath("/products/" + productId + "/customize");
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
