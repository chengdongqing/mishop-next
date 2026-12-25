import * as rpc from "./rpc-actions";
import type { IFont } from "@pod/types/font";
import type { IResourceCategory, SimpleResourceCategory } from "@pod/types/resource";
import { requestRpc, type Page, type PageRequest } from "@pod/utils/request";
import type { ResourceRecord } from "@pod/contracts/api/resources";
import type { PageResult } from "@pod/contracts/api/v1";
import {
  pageParams,
  resourcePage,
  legacyResource,
  categoryList,
  categoryCreate,
  categoryUpdate,
  categoryGet,
  categoryClone,
  removeResource,
} from "./resource-adapter";

export function fetchAllCustomFonts() {
  return requestRpc<{ items: ResourceRecord[] }, IFont[]>(
    () => rpc.listAllFonts({}),
    (v) => v.items.map(legacyResource<IFont>),
  );
}
export function fetchGoogleFontFamilies(name: string) {
  return requestRpc<{ items: string[] }, string[]>(
    () => rpc.listGoogleFonts({ query: { search: name } }),
    (v) => v.items,
  );
}
export interface GoogleFontVariantResponse {
  category: string;
  family: string;
  files: Record<string, string>;
  kind: string;
  lastModified: string;
  menu: string;
  subsets: string[];
  variants: string[];
  version: string;
}

export function fetchGoogleFontVariants(family: string) {
  return requestRpc<GoogleFontVariantResponse, GoogleFontVariantResponse>(
    () => rpc.getGoogleFont({ params: { family: family } }),
    (v) => v,
  );
}
export function fetchCustomFontPageable(data: PageRequest & { name?: string }) {
  return requestRpc<PageResult<ResourceRecord>, Page<IFont>>(
    () => rpc.listFonts({ query: pageParams(data) }),
    resourcePage<IFont>,
  );
}
export function deleteCustomFont(id: number) {
  return removeResource("custom-fonts", id);
}
export function createCustomFont(name: string, url: string) {
  return requestRpc<ResourceRecord, IFont>(
    () => rpc.createFont({ body: { name, url } }),
    legacyResource<IFont>,
  );
}
export function modifyCustomFont(data: Partial<IFont>) {
  return requestRpc<ResourceRecord, IFont>(
    () => rpc.updateFont({ params: { id: data.id }, body: { name: data.name, url: data.url } }),
    legacyResource<IFont>,
  );
}
const path = "font-categories";
export function fetchFontCategories() {
  return categoryList<IResourceCategory>(path);
}
export function deleteFontCategory(id: number) {
  return removeResource(path, id);
}
export function cloneFontCategory(id: number) {
  return categoryClone<SimpleResourceCategory>(path, id);
}
export function createFontCategory(data: Partial<SimpleResourceCategory>) {
  return categoryCreate<SimpleResourceCategory>(path, data);
}
export function modifyFontCategory(data: Partial<SimpleResourceCategory>) {
  return categoryUpdate<SimpleResourceCategory>(path, data);
}
export function fetchFontCategory(id: number) {
  return categoryGet<SimpleResourceCategory>(path, id);
}
