import {
  categoryList,
  categoryCreate,
  categoryUpdate,
  categoryGet,
  categoryClone,
  removeResource,
} from "./resource-adapter";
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
export function createColorCategory(data: Partial<SimpleResourceCategory>) {
  return categoryCreate<SimpleResourceCategory>(path, data);
}
export function modifyColorCategory(data: Partial<SimpleResourceCategory>) {
  return categoryUpdate<SimpleResourceCategory>(path, data);
}
export function fetchColorCategory(id: number) {
  return categoryGet<SimpleResourceCategory>(path, id);
}
