"use server";
import { invokeBusinessRpc } from "@pod/server/api/rpc/policy";
import * as resources from "@pod/server/api/rpc/material-categories";
import type { MaterialCategoryInput } from "@pod/utils/artwork/material";
export async function fetchMaterialCategories() {
  return invokeBusinessRpc(resources.listMaterialCategories, "read");
}
export async function saveMaterialCategory(value: MaterialCategoryInput) {
  return invokeBusinessRpc(resources.saveMaterialCategory, "edit", value);
}
export async function removeMaterialCategory(id: number) {
  return invokeBusinessRpc(resources.deleteMaterialCategory, "edit", id);
}

export async function saveMaterialOption(
  categoryId: number,
  item: MaterialCategoryInput["items"][number],
) {
  return invokeBusinessRpc(resources.saveMaterialOption, "edit", categoryId, item);
}
export async function removeMaterialOption(categoryId: number, id: number) {
  return invokeBusinessRpc(resources.removeMaterialOption, "edit", categoryId, id);
}
