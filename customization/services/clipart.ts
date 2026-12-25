import * as rpc from "./rpc-actions";
import type { IResourceCategory } from "@pod/types/resource";
import { requestRpc, type PageRequest } from "@pod/utils/request";
import type { ResourceRecord } from "@pod/contracts/api/resources";
import {
  categoryList,
  categoryCreate,
  categoryUpdate,
  categoryGet,
  categoryClone,
  removeResource,
  legacyResource,
} from "./resource-adapter";
const path = "clipart-categories";
export function fetchClipartCategoryTree() {
  return requestRpc<{ items: ResourceRecord[] }, IResourceCategory[]>(
    () => rpc.listClipartTree({}),
    (v) => v.items.map(legacyResource<IResourceCategory>),
  );
}
export function fetchClipartCategoryTreeLazy(
  pid?: number | null,
  data?: PageRequest & { keyword?: string },
) {
  return categoryList<IResourceCategory>(path, { orderBy: "id", orderType: "desc", ...data }, pid);
}
export function findParentIds(id: number) {
  return requestRpc<{ ids: number[] }, number[]>(
    () => rpc.listClipartAncestors({ params: { id: id } }),
    (v) => v.ids,
  );
}
export function deleteClipartCategory(id: number) {
  return removeResource(path, id);
}
export function cloneClipartCategory(id: number) {
  return categoryClone<IResourceCategory>(path, id);
}
export function createClipartCategory(data: Partial<IResourceCategory>) {
  return categoryCreate<IResourceCategory>(path, data);
}
export function modifyClipartCategory(data: Partial<IResourceCategory>) {
  return categoryUpdate<IResourceCategory>(path, data);
}
export function fetchClipartCategory(id: number) {
  return categoryGet<IResourceCategory>(path, id);
}
