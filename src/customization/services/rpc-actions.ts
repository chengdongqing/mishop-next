"use server";
import { invokeBusinessRpc } from "@pod/server/api/rpc/policy";
import * as artworks from "@pod/server/api/rpc/artworks";
import * as assets from "@pod/server/api/rpc/assets";
import * as resources from "@pod/server/api/rpc/resources";
import * as materialResources from "@pod/server/api/rpc/material-categories";
import * as extras from "@pod/server/api/rpc/resource-extras";
import * as jobs from "@pod/server/api/rpc/teeinblue-imports";
import type {
  ArtworkInput,
  ArtworkListInput,
  ListInput,
  MusicSearchInput,
} from "@pod/contracts/api/v1";
import type {
  CategoryInput as ResourceCategoryInput,
  CategoryListInput,
  ResourceRelationInput,
  RelationListInput,
  FontInput,
  PlanImageInput,
  PlanImageListInput,
} from "@pod/contracts/api/resources";
import type { TeeinblueJobInput } from "@pod/contracts/api/imports";

export async function cloneAdditionalOptions(id: number) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_additional_options").clone,
    "edit",
    id,
  );
}
export async function getAdditionalOptions(id: number) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_additional_options").get,
    "read",
    id,
  );
}
export async function updateAdditionalOptions(id: number, input: ResourceCategoryInput) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_additional_options").update,
    "edit",
    id,
    input,
  );
}
export async function removeAdditionalOptions(id: number) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_additional_options").remove,
    "edit",
    id,
  );
}
export async function listAdditionalOptions(filters: CategoryListInput = {}) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_additional_options").list,
    "read",
    filters,
  );
}
export async function createAdditionalOptions(input: ResourceCategoryInput) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_additional_options").create,
    "edit",
    input,
  );
}
export async function cloneAdditionalProducts(id: number) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_additional_products").clone,
    "edit",
    id,
  );
}
export async function getAdditionalProducts(id: number) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_additional_products").get,
    "read",
    id,
  );
}
export async function updateAdditionalProducts(id: number, input: ResourceCategoryInput) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_additional_products").update,
    "edit",
    id,
    input,
  );
}
export async function removeAdditionalProducts(id: number) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_additional_products").remove,
    "edit",
    id,
  );
}
export async function listAdditionalProducts(filters: CategoryListInput = {}) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_additional_products").list,
    "read",
    filters,
  );
}
export async function createAdditionalProducts(input: ResourceCategoryInput) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_additional_products").create,
    "edit",
    input,
  );
}
export async function cloneArtwork(id: number) {
  return invokeBusinessRpc(artworks.cloneArtwork, "edit", id);
}
export async function getArtworkExport(id: number) {
  return invokeBusinessRpc(artworks.getArtworkExport, "read", id);
}
export async function getArtwork(id: number) {
  return invokeBusinessRpc(artworks.getArtwork, "read", id);
}
export async function updateArtwork(id: number, input: Partial<ArtworkInput>) {
  return invokeBusinessRpc(artworks.updateArtwork, "edit", id, input);
}
export async function deleteArtwork(id: number) {
  return invokeBusinessRpc(artworks.deleteArtwork, "edit", id);
}
export async function listArtworks(filters: ArtworkListInput = {}) {
  return invokeBusinessRpc(artworks.listArtworks, "read", filters);
}
export async function createArtwork(input: ArtworkInput) {
  return invokeBusinessRpc(artworks.createArtwork, "edit", input);
}
export async function uploadAdminAsset(form: FormData) {
  return invokeBusinessRpc(assets.uploadAdminAsset, "edit", form);
}
export async function listClipartAncestors(id: number) {
  return invokeBusinessRpc(resources.listClipartAncestors, "read", id);
}
export async function cloneClipartCategories(id: number) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_cli_part_category").clone,
    "edit",
    id,
  );
}
export async function getClipartCategories(id: number) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_cli_part_category").get,
    "read",
    id,
  );
}
export async function updateClipartCategories(id: number, input: ResourceCategoryInput) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_cli_part_category").update,
    "edit",
    id,
    input,
  );
}
export async function removeClipartCategories(id: number) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_cli_part_category").remove,
    "edit",
    id,
  );
}
export async function listClipartTreeResources(id: number) {
  return invokeBusinessRpc(resources.listClipartTreeResources, "read", id);
}
export async function listClipartCategories(filters: CategoryListInput = {}) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_cli_part_category").list,
    "read",
    filters,
  );
}
export async function createClipartCategories(input: ResourceCategoryInput) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_cli_part_category").create,
    "edit",
    input,
  );
}
export async function listClipartTree() {
  return invokeBusinessRpc(resources.listClipartTree, "read");
}
export async function cloneColorCategories(id: number) {
  return invokeBusinessRpc(resources.categoryOperations("custom_color_category").clone, "edit", id);
}
export async function getColorCategories(id: number) {
  return invokeBusinessRpc(resources.categoryOperations("custom_color_category").get, "read", id);
}
export async function updateColorCategories(id: number, input: ResourceCategoryInput) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_color_category").update,
    "edit",
    id,
    input,
  );
}
export async function removeColorCategories(id: number) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_color_category").remove,
    "edit",
    id,
  );
}
export async function listColorCategories(filters: CategoryListInput = {}) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_color_category").list,
    "read",
    filters,
  );
}
export async function createColorCategories(input: ResourceCategoryInput) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_color_category").create,
    "edit",
    input,
  );
}
export async function updateFont(id: number, input: FontInput) {
  return invokeBusinessRpc(resources.updateFont, "edit", id, input);
}
export async function deleteFont(id: number) {
  return invokeBusinessRpc(resources.deleteFont, "edit", id);
}
export async function listAllFonts() {
  return invokeBusinessRpc(resources.listAllFonts, "read");
}
export async function listFonts(filters: ListInput = {}) {
  return invokeBusinessRpc(resources.listFonts, "read", filters);
}
export async function createFont(input: FontInput) {
  return invokeBusinessRpc(resources.createFont, "edit", input);
}
export async function cloneFontCategories(id: number) {
  return invokeBusinessRpc(resources.categoryOperations("custom_font_category").clone, "edit", id);
}
export async function getFontCategories(id: number) {
  return invokeBusinessRpc(resources.categoryOperations("custom_font_category").get, "read", id);
}
export async function updateFontCategories(id: number, input: ResourceCategoryInput) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_font_category").update,
    "edit",
    id,
    input,
  );
}
export async function removeFontCategories(id: number) {
  return invokeBusinessRpc(resources.categoryOperations("custom_font_category").remove, "edit", id);
}
export async function listFontCategories(filters: CategoryListInput = {}) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_font_category").list,
    "read",
    filters,
  );
}
export async function createFontCategories(input: ResourceCategoryInput) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_font_category").create,
    "edit",
    input,
  );
}
export async function getGoogleFont(family: string) {
  return invokeBusinessRpc(assets.getGoogleFont, "read", family);
}
export async function listGoogleFonts(search = "") {
  return invokeBusinessRpc(assets.listGoogleFonts, "read", search);
}
export async function applyImageEffects(form: FormData) {
  return invokeBusinessRpc(extras.applyImageEffects, "edit", form);
}
export async function listImageEffects() {
  return invokeBusinessRpc(extras.listImageEffects, "read");
}
export async function deleteTeeinblueImport(id: number) {
  return invokeBusinessRpc(jobs.deleteTeeinblueImport, "edit", id);
}
export async function startTeeinblueImport(input: TeeinblueJobInput) {
  return invokeBusinessRpc(jobs.startTeeinblueImport, "edit", input);
}
export async function listTeeinblueImports() {
  return invokeBusinessRpc(jobs.listTeeinblueImports, "edit");
}
export async function clearTeeinblueImports() {
  return invokeBusinessRpc(jobs.clearTeeinblueImports, "edit");
}
export async function languages(scope: "all" | "available" = "available") {
  return invokeBusinessRpc(extras.languages, "read", scope);
}
export async function cloneMapStyles(id: number) {
  return invokeBusinessRpc(resources.categoryOperations("custom_map_styles").clone, "edit", id);
}
export async function getMapStyles(id: number) {
  return invokeBusinessRpc(resources.categoryOperations("custom_map_styles").get, "read", id);
}
export async function updateMapStyles(id: number, input: ResourceCategoryInput) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_map_styles").update,
    "edit",
    id,
    input,
  );
}
export async function removeMapStyles(id: number) {
  return invokeBusinessRpc(resources.categoryOperations("custom_map_styles").remove, "edit", id);
}
export async function listMapStyles(filters: CategoryListInput = {}) {
  return invokeBusinessRpc(resources.categoryOperations("custom_map_styles").list, "read", filters);
}
export async function createMapStyles(input: ResourceCategoryInput) {
  return invokeBusinessRpc(resources.categoryOperations("custom_map_styles").create, "edit", input);
}
export async function cloneMulticolorCategories(id: number) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_multicolor_category").clone,
    "edit",
    id,
  );
}
export async function getMulticolorCategories(id: number) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_multicolor_category").get,
    "read",
    id,
  );
}
export async function updateMulticolorCategories(id: number, input: ResourceCategoryInput) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_multicolor_category").update,
    "edit",
    id,
    input,
  );
}
export async function removeMulticolorCategories(id: number) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_multicolor_category").remove,
    "edit",
    id,
  );
}
export async function listMulticolorCategories(filters: CategoryListInput = {}) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_multicolor_category").list,
    "read",
    filters,
  );
}
export async function createMulticolorCategories(input: ResourceCategoryInput) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_multicolor_category").create,
    "edit",
    input,
  );
}
export async function musicRecommendations() {
  return invokeBusinessRpc(extras.musicRecommendations, "read");
}
export async function musicSearch(filters: MusicSearchInput = {}) {
  return invokeBusinessRpc(extras.musicSearch, "read", filters);
}
export async function updatePlanImage(id: number, input: PlanImageInput) {
  return invokeBusinessRpc(resources.updatePlanImage, "edit", id, input);
}
export async function deletePlanImage(id: number) {
  return invokeBusinessRpc(resources.deletePlanImage, "edit", id);
}
export async function listPlanImages(filters: PlanImageListInput = {}) {
  return invokeBusinessRpc(resources.listPlanImages, "read", filters);
}
export async function createPlanImage(input: PlanImageInput) {
  return invokeBusinessRpc(resources.createPlanImage, "edit", input);
}
export async function productSkuOptions(filters: ListInput = {}) {
  return invokeBusinessRpc(extras.productSkuOptions, "read", filters);
}
export async function updateRelation(id: number, input: ResourceRelationInput) {
  return invokeBusinessRpc(resources.updateRelation, "edit", id, input);
}
export async function deleteRelation(id: number) {
  return invokeBusinessRpc(resources.deleteRelation, "edit", id);
}
export async function orderRelations(ids: number[]) {
  return invokeBusinessRpc(resources.orderRelations, "edit", ids);
}
export async function listRelations(filters: RelationListInput = {}) {
  return invokeBusinessRpc(resources.listRelations, "read", filters);
}
export async function createRelation(input: ResourceRelationInput) {
  return invokeBusinessRpc(resources.createRelation, "edit", input);
}
export async function shopConfig() {
  return invokeBusinessRpc(extras.shopConfig, "read");
}
export async function translations() {
  return invokeBusinessRpc(extras.translations, "read");
}

export async function listMaterialCategoryRecords(filters: CategoryListInput = {}) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_material_category").list,
    "read",
    filters,
  );
}
export async function getMaterialCategoryRecord(id: number) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_material_category").get,
    "read",
    id,
  );
}
export async function createMaterialCategoryRecord(input: ResourceCategoryInput) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_material_category").create,
    "edit",
    input,
  );
}
export async function updateMaterialCategoryRecord(id: number, input: ResourceCategoryInput) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_material_category").update,
    "edit",
    id,
    input,
  );
}
export async function cloneMaterialCategoryRecord(id: number) {
  return invokeBusinessRpc(
    resources.categoryOperations("custom_material_category").clone,
    "edit",
    id,
  );
}
export async function removeMaterialCategoryRecord(id: number) {
  return invokeBusinessRpc(materialResources.deleteMaterialCategory, "edit", id);
}
