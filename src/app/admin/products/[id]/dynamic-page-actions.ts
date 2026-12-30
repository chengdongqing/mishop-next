"use server";
import {
  readStoredDynamicLibrary,
  readStoredDynamicCatalogPages,
  readStoredDynamicPageSummary,
  readStoredDynamicPage,
  saveStoredDynamicPage,
  bindStoredDynamicPage,
  deleteStoredDynamicPage,
} from "@/modules/admin/dynamic-page/persistence";
export async function readDynamicPageLibrary(productId?: number) {
  return readStoredDynamicLibrary(productId);
}
export async function readDynamicPageDraft(id: number) {
  return readStoredDynamicPage(id);
}
export async function storeDynamicPageDraft(productId: number | undefined, draft: unknown) {
  return saveStoredDynamicPage(productId, draft);
}
export async function bindDynamicPageDraft(productId: number, pageId: number | null) {
  return bindStoredDynamicPage(productId, pageId);
}
export async function deleteDynamicPageDraft(id: number, revision: number) {
  return deleteStoredDynamicPage(id, revision);
}

export async function readDynamicCatalogPages(input: unknown = {}, publishedOnly = false) {
  return readStoredDynamicCatalogPages(input, publishedOnly);
}
export async function readDynamicPageSummary(id: number) {
  return readStoredDynamicPageSummary(id);
}
