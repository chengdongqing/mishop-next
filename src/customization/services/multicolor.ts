import { categoryList, categoryClone, removeResource } from "./resource-adapter";
import type { IResourceCategory, SimpleResourceCategory } from "@pod/types/resource";

const path = "multicolor-categories";
export function fetchMulticolorCategories() {
  return categoryList<IResourceCategory>(path);
}
export function deleteMulticolorCategory(id: number) {
  return removeResource(path, id);
}
export function cloneMulticolorCategory(id: number) {
  return categoryClone<SimpleResourceCategory>(path, id);
}
