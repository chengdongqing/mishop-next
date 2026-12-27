import { categoryList, categoryClone, removeResource } from "./resource-adapter";
import type { IResourceCategory, SimpleResourceCategory } from "@pod/types/resource";
import { type PageRequest } from "@pod/utils/request";

const path = "additional-options";
export function fetchAdditionalCategories(data?: PageRequest & { name?: string }) {
  return categoryList<IResourceCategory>(path, data);
}
export function deleteAdditionalCategory(id: number) {
  return removeResource(path, id);
}
export function cloneAdditionalCategory(id: number) {
  return categoryClone<SimpleResourceCategory>(path, id);
}
