import { categoryList, categoryClone, removeResource } from "./resource-adapter";
import type { IResourceCategory, SimpleResourceCategory } from "@pod/types/resource";
import { type PageRequest } from "@pod/utils/request";

const path = "map-styles";
export function fetchMapStyles(data?: PageRequest & { name?: string }) {
  return categoryList<IResourceCategory>(path, data);
}
export function deleteMapStyle(id: number) {
  return removeResource(path, id);
}
export function cloneMapStyle(id: number) {
  return categoryClone<SimpleResourceCategory>(path, id);
}
