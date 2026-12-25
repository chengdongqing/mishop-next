import {
  categoryList,
  categoryCreate,
  categoryUpdate,
  categoryGet,
  categoryClone,
  removeResource,
} from "./resource-adapter";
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
export function createAdditionalCategory(data: Partial<SimpleResourceCategory>) {
  return categoryCreate<SimpleResourceCategory>(path, data);
}
export function modifyAdditionalCategory(data: Partial<SimpleResourceCategory>) {
  return categoryUpdate<SimpleResourceCategory>(path, data);
}
export function fetchAdditionalCategory(id: number) {
  return categoryGet<SimpleResourceCategory>(path, id);
}
