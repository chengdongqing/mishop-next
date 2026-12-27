"use server";
import { revalidateProductPresentation } from "@/modules/storefront/product-revalidation";
import { PUBLIC_TAGS, expirePublicTags } from "@/modules/storefront/public-cache";
import { previewProvidedProduct } from "@/modules/admin/product-import";

import { importProductDraft, createProductDraft } from "@/modules/admin/product-create";
import { saveCatalog } from "@/modules/admin/editor";
import { changePublication } from "@/modules/admin/publish";
import { deleteProductDraft } from "@/modules/admin/product-delete";
import { revalidatePath } from "next/cache";

export async function publishProduct(productId: number, expected: boolean, version?: string) {
  const result = await changePublication({ productId, expected, version });
  if (result.ok) {
    refreshCatalog(productId);
  }
  return result;
}

export async function removeCatalogDraft(id: number, expectedName: string) {
  const result = await deleteProductDraft(id, expectedName);
  if (result.ok) refreshCatalog(id);
  return result;
}

export async function updateCatalog(
  id: number,
  version: string,
  input: unknown,
  labelIds: number[],
) {
  const result = await saveCatalog(id, version, input, labelIds);
  if (result.ok) {
    refreshCatalog(id);
  }
  return result;
}

function refreshCatalog(id: number) {
  expirePublicTags([PUBLIC_TAGS.product(id), PUBLIC_TAGS.hotNames]);
  revalidatePath("/admin");
  revalidatePath("/admin/products");
  revalidatePath("/admin/products/" + id);
  revalidatePath("/(shop)", "layout");
  revalidatePath("/[locale]", "page");
  revalidatePath("/[locale]/category/[id]", "page");
  revalidateProductPresentation();
}

export async function createCatalogDraft(input: unknown) {
  const result = await createProductDraft(input);
  if (result.ok) refreshCatalog(result.data);
  return result;
}

export async function importCatalogDraft(input: unknown) {
  const result = await importProductDraft(input);
  if (result.ok) refreshCatalog(result.data);
  return result;
}

export async function previewCatalogDraft(input: unknown) {
  return previewProvidedProduct(input);
}
