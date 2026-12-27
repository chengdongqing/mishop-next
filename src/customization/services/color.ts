import { categoryList, categoryClone, removeResource } from "./resource-adapter";
import type { IResourceCategory, SimpleResourceCategory } from "@pod/types/resource";

const path = "color-categories";
export function fetchColorCategories() {
  return categoryList<IResourceCategory>(path);
}
export function deleteColorCategory(id: number) {
  return removeResource(path, id);
}
export function cloneColorCategory(id: number) {
  return categoryClone<SimpleResourceCategory>(path, id);
}
