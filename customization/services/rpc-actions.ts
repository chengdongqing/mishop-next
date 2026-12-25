"use server";
import { invokeRpc, type RpcArgs } from "@pod/server/api/rpc/policy";
import * as artworks from "@pod/server/api/rpc/artworks";
import * as assets from "@pod/server/api/rpc/assets";
import * as resources from "@pod/server/api/rpc/resources";
import * as extras from "@pod/server/api/rpc/resource-extras";
import * as jobs from "@pod/server/api/rpc/teeinblue-imports";

export async function cloneAdditionalOptions(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_additional_options").clone, "edit", args);
}
export async function getAdditionalOptions(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_additional_options").get, "read", args);
}
export async function updateAdditionalOptions(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_additional_options").update, "edit", args);
}
export async function removeAdditionalOptions(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_additional_options").remove, "edit", args);
}
export async function listAdditionalOptions(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_additional_options").list, "read", args);
}
export async function createAdditionalOptions(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_additional_options").create, "edit", args);
}
export async function cloneAdditionalProducts(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_additional_products").clone, "edit", args);
}
export async function getAdditionalProducts(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_additional_products").get, "read", args);
}
export async function updateAdditionalProducts(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_additional_products").update, "edit", args);
}
export async function removeAdditionalProducts(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_additional_products").remove, "edit", args);
}
export async function listAdditionalProducts(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_additional_products").list, "read", args);
}
export async function createAdditionalProducts(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_additional_products").create, "edit", args);
}
export async function getArtworkCategory(args: RpcArgs = {}) {
  return invokeRpc(artworks.getArtworkCategory, "read", args);
}
export async function updateArtworkCategory(args: RpcArgs = {}) {
  return invokeRpc(artworks.updateArtworkCategory, "edit", args);
}
export async function deleteArtworkCategory(args: RpcArgs = {}) {
  return invokeRpc(artworks.deleteArtworkCategory, "edit", args);
}
export async function listArtworkCategories(args: RpcArgs = {}) {
  return invokeRpc(artworks.listArtworkCategories, "read", args);
}
export async function createArtworkCategory(args: RpcArgs = {}) {
  return invokeRpc(artworks.createArtworkCategory, "edit", args);
}
export async function cloneArtwork(args: RpcArgs = {}) {
  return invokeRpc(artworks.cloneArtwork, "edit", args);
}
export async function getArtworkExport(args: RpcArgs = {}) {
  return invokeRpc(artworks.getArtworkExport, "read", args);
}
export async function getArtwork(args: RpcArgs = {}) {
  return invokeRpc(artworks.getArtwork, "read", args);
}
export async function updateArtwork(args: RpcArgs = {}) {
  return invokeRpc(artworks.updateArtwork, "edit", args);
}
export async function deleteArtwork(args: RpcArgs = {}) {
  return invokeRpc(artworks.deleteArtwork, "edit", args);
}
export async function artworkImportStatus(args: RpcArgs = {}) {
  return invokeRpc(artworks.artworkImportStatus, "read", args);
}
export async function createArtworkImport(args: RpcArgs = {}) {
  return invokeRpc(artworks.createArtworkImport, "edit", args);
}
export async function listArtworks(args: RpcArgs = {}) {
  return invokeRpc(artworks.listArtworks, "read", args);
}
export async function createArtwork(args: RpcArgs = {}) {
  return invokeRpc(artworks.createArtwork, "edit", args);
}
export async function uploadAdminAsset(args: RpcArgs = {}) {
  return invokeRpc(assets.uploadAdminAsset, "edit", args);
}
export async function listClipartAncestors(args: RpcArgs = {}) {
  return invokeRpc(resources.listClipartAncestors, "read", args);
}
export async function cloneClipartCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_cli_part_category").clone, "edit", args);
}
export async function getClipartCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_cli_part_category").get, "read", args);
}
export async function updateClipartCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_cli_part_category").update, "edit", args);
}
export async function removeClipartCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_cli_part_category").remove, "edit", args);
}
export async function listClipartTreeResources(args: RpcArgs = {}) {
  return invokeRpc(resources.listClipartTreeResources, "read", args);
}
export async function listClipartCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_cli_part_category").list, "read", args);
}
export async function createClipartCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_cli_part_category").create, "edit", args);
}
export async function listClipartTree(args: RpcArgs = {}) {
  return invokeRpc(resources.listClipartTree, "read", args);
}
export async function cloneColorCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_color_category").clone, "edit", args);
}
export async function getColorCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_color_category").get, "read", args);
}
export async function updateColorCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_color_category").update, "edit", args);
}
export async function removeColorCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_color_category").remove, "edit", args);
}
export async function listColorCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_color_category").list, "read", args);
}
export async function createColorCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_color_category").create, "edit", args);
}
export async function updateFont(args: RpcArgs = {}) {
  return invokeRpc(resources.updateFont, "edit", args);
}
export async function deleteFont(args: RpcArgs = {}) {
  return invokeRpc(resources.deleteFont, "edit", args);
}
export async function listAllFonts(args: RpcArgs = {}) {
  return invokeRpc(resources.listAllFonts, "read", args);
}
export async function listFonts(args: RpcArgs = {}) {
  return invokeRpc(resources.listFonts, "read", args);
}
export async function createFont(args: RpcArgs = {}) {
  return invokeRpc(resources.createFont, "edit", args);
}
export async function cloneFontCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_font_category").clone, "edit", args);
}
export async function getFontCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_font_category").get, "read", args);
}
export async function updateFontCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_font_category").update, "edit", args);
}
export async function removeFontCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_font_category").remove, "edit", args);
}
export async function listFontCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_font_category").list, "read", args);
}
export async function createFontCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_font_category").create, "edit", args);
}
export async function getGoogleFont(args: RpcArgs = {}) {
  return invokeRpc(assets.getGoogleFont, "read", args);
}
export async function listGoogleFonts(args: RpcArgs = {}) {
  return invokeRpc(assets.listGoogleFonts, "read", args);
}
export async function applyImageEffects(args: RpcArgs = {}) {
  return invokeRpc(extras.applyImageEffects, "edit", args);
}
export async function listImageEffects(args: RpcArgs = {}) {
  return invokeRpc(extras.listImageEffects, "read", args);
}
export async function repairTeeinblueImport(args: RpcArgs = {}) {
  return invokeRpc(jobs.repairTeeinblueImport, "edit", args);
}
export async function getTeeinblueImport(args: RpcArgs = {}) {
  return invokeRpc(jobs.getTeeinblueImport, "edit", args);
}
export async function deleteTeeinblueImport(args: RpcArgs = {}) {
  return invokeRpc(jobs.deleteTeeinblueImport, "edit", args);
}
export async function startTeeinblueImport(args: RpcArgs = {}) {
  return invokeRpc(jobs.startTeeinblueImport, "edit", args);
}
export async function listTeeinblueImports(args: RpcArgs = {}) {
  return invokeRpc(jobs.listTeeinblueImports, "edit", args);
}
export async function clearTeeinblueImports(args: RpcArgs = {}) {
  return invokeRpc(jobs.clearTeeinblueImports, "edit", args);
}
export async function languages(args: RpcArgs = {}) {
  return invokeRpc(extras.languages, "read", args);
}
export async function cloneMapStyles(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_map_styles").clone, "edit", args);
}
export async function getMapStyles(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_map_styles").get, "read", args);
}
export async function updateMapStyles(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_map_styles").update, "edit", args);
}
export async function removeMapStyles(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_map_styles").remove, "edit", args);
}
export async function listMapStyles(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_map_styles").list, "read", args);
}
export async function createMapStyles(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_map_styles").create, "edit", args);
}
export async function cloneMulticolorCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_multicolor_category").clone, "edit", args);
}
export async function getMulticolorCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_multicolor_category").get, "read", args);
}
export async function updateMulticolorCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_multicolor_category").update, "edit", args);
}
export async function removeMulticolorCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_multicolor_category").remove, "edit", args);
}
export async function listMulticolorCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_multicolor_category").list, "read", args);
}
export async function createMulticolorCategories(args: RpcArgs = {}) {
  return invokeRpc(resources.categoryEndpoints("custom_multicolor_category").create, "edit", args);
}
export async function musicRecommendations(args: RpcArgs = {}) {
  return invokeRpc(extras.musicRecommendations, "read", args);
}
export async function musicSearch(args: RpcArgs = {}) {
  return invokeRpc(extras.musicSearch, "read", args);
}
export async function updatePlanImage(args: RpcArgs = {}) {
  return invokeRpc(resources.updatePlanImage, "edit", args);
}
export async function deletePlanImage(args: RpcArgs = {}) {
  return invokeRpc(resources.deletePlanImage, "edit", args);
}
export async function listPlanImages(args: RpcArgs = {}) {
  return invokeRpc(resources.listPlanImages, "read", args);
}
export async function createPlanImage(args: RpcArgs = {}) {
  return invokeRpc(resources.createPlanImage, "edit", args);
}
export async function productSkuOptions(args: RpcArgs = {}) {
  return invokeRpc(extras.productSkuOptions, "read", args);
}
export async function updateRelation(args: RpcArgs = {}) {
  return invokeRpc(resources.updateRelation, "edit", args);
}
export async function deleteRelation(args: RpcArgs = {}) {
  return invokeRpc(resources.deleteRelation, "edit", args);
}
export async function orderRelations(args: RpcArgs = {}) {
  return invokeRpc(resources.orderRelations, "edit", args);
}
export async function listRelations(args: RpcArgs = {}) {
  return invokeRpc(resources.listRelations, "read", args);
}
export async function createRelation(args: RpcArgs = {}) {
  return invokeRpc(resources.createRelation, "edit", args);
}
export async function shopConfig(args: RpcArgs = {}) {
  return invokeRpc(extras.shopConfig, "read", args);
}
export async function translations(args: RpcArgs = {}) {
  return invokeRpc(extras.translations, "read", args);
}
