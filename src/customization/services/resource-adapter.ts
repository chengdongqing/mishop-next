import * as rpc from "./rpc-actions";
import type {
  ResourceRecord,
  CategoryInput,
  ResourceRelationInput,
} from "@pod/contracts/api/resources";
import type { PageResult, JsonObject } from "@pod/contracts/api/v1";
import type { IResource, IResourceCategory } from "@pod/types/resource";
import { requestRpc, type Page, type PageRequest } from "@pod/utils/request";

const categoryActions = {
  "clipart-categories": {
    list: rpc.listClipartCategories,
    create: rpc.createClipartCategories,
    get: rpc.getClipartCategories,
    update: rpc.updateClipartCategories,
    clone: rpc.cloneClipartCategories,
    remove: rpc.removeClipartCategories,
  },
  "font-categories": {
    list: rpc.listFontCategories,
    create: rpc.createFontCategories,
    get: rpc.getFontCategories,
    update: rpc.updateFontCategories,
    clone: rpc.cloneFontCategories,
    remove: rpc.removeFontCategories,
  },
  "material-categories": {
    list: rpc.listMaterialCategoryRecords,
    create: rpc.createMaterialCategoryRecord,
    get: rpc.getMaterialCategoryRecord,
    update: rpc.updateMaterialCategoryRecord,
    clone: rpc.cloneMaterialCategoryRecord,
    remove: rpc.removeMaterialCategoryRecord,
  },
  "color-categories": {
    list: rpc.listColorCategories,
    create: rpc.createColorCategories,
    get: rpc.getColorCategories,
    update: rpc.updateColorCategories,
    clone: rpc.cloneColorCategories,
    remove: rpc.removeColorCategories,
  },
  "multicolor-categories": {
    list: rpc.listMulticolorCategories,
    create: rpc.createMulticolorCategories,
    get: rpc.getMulticolorCategories,
    update: rpc.updateMulticolorCategories,
    clone: rpc.cloneMulticolorCategories,
    remove: rpc.removeMulticolorCategories,
  },
  "additional-options": {
    list: rpc.listAdditionalOptions,
    create: rpc.createAdditionalOptions,
    get: rpc.getAdditionalOptions,
    update: rpc.updateAdditionalOptions,
    clone: rpc.cloneAdditionalOptions,
    remove: rpc.removeAdditionalOptions,
  },
  "additional-products": {
    list: rpc.listAdditionalProducts,
    create: rpc.createAdditionalProducts,
    get: rpc.getAdditionalProducts,
    update: rpc.updateAdditionalProducts,
    clone: rpc.cloneAdditionalProducts,
    remove: rpc.removeAdditionalProducts,
  },
  "map-styles": {
    list: rpc.listMapStyles,
    create: rpc.createMapStyles,
    get: rpc.getMapStyles,
    update: rpc.updateMapStyles,
    clone: rpc.cloneMapStyles,
    remove: rpc.removeMapStyles,
  },
} as const;
type CategoryKind = keyof typeof categoryActions;
type RemovableKind = CategoryKind | "custom-fonts" | "plan-images";
export function legacyResource<T>(record: ResourceRecord): T {
  return { ...record.details, id: record.id, name: record.name } as T;
}
export function resourcePage<T>(page: PageResult<ResourceRecord>): Page<T> {
  return { rows: page.items.map(legacyResource<T>), total: page.total };
}
export function pageParams(data: PageRequest & { name?: string; keyword?: string } = {}) {
  const sort: Record<string, string> = {
    id: "id",
    name: "name",
    title: "name",
    createtime: "createdAt",
    updatetime: "updatedAt",
    order: "position",
  };
  return {
    page: data.page,
    pageSize: data.limit || 500,
    sort: data.orderBy ? sort[data.orderBy] || "id" : undefined,
    direction: data.orderType,
    search: data.name ?? data.keyword,
  };
}
function categoryInput(data: Partial<IResourceCategory>): CategoryInput {
  return {
    name: data.name,
    parentId: data.pid,
    displayType: data.type,
    thumbnail: data.thumb_image,
    thumbnailUrl: data.thumb_image_url,
    childrenDisplayType: data.children_type,
    settings: data.json as JsonObject | undefined,
  };
}
export function categoryList<T>(
  path: CategoryKind,
  data?: PageRequest & { name?: string; keyword?: string },
  parentId?: number | null,
) {
  return requestRpc<PageResult<ResourceRecord>, Page<T>>(
    () => categoryActions[path].list({ ...pageParams(data), parentId: parentId ?? undefined }),
    resourcePage<T>,
  );
}
export function categoryCreate<T>(path: CategoryKind, data: Partial<IResourceCategory>) {
  return requestRpc<ResourceRecord, T>(
    () => categoryActions[path].create(categoryInput(data)),
    legacyResource<T>,
  );
}
export function categoryUpdate<T>(path: CategoryKind, data: Partial<IResourceCategory>) {
  return requestRpc<ResourceRecord, T>(
    () => categoryActions[path].update(data.id ?? 0, categoryInput(data)),
    legacyResource<T>,
  );
}
export function categoryGet<T>(path: CategoryKind, id: number) {
  return requestRpc<ResourceRecord, T>(() => categoryActions[path].get(id), legacyResource<T>);
}
export function categoryClone<T>(path: CategoryKind, id: number) {
  return requestRpc<ResourceRecord, T>(() => categoryActions[path].clone(id), legacyResource<T>);
}
export function removeResource(path: RemovableKind, id: number) {
  return requestRpc<{ deleted: boolean }, boolean>(
    () =>
      path === "custom-fonts"
        ? rpc.deleteFont(id)
        : path === "plan-images"
          ? rpc.deletePlanImage(id)
          : categoryActions[path].remove(id),
    (v) => v.deleted,
  );
}
export function relationInput(data: Partial<IResource>): ResourceRelationInput {
  const fields = [
    "width",
    "height",
    "image",
    "image_url",
    "thumb_image",
    "thumb_image_url",
    "origin_image",
    "color",
    "origin_name",
    "product_id",
    "sku_id",
    "sku_price",
    "currency_symbol",
    "product_name",
    "product_sku_text",
    "product_sku",
    "map_style_url",
    "list",
  ] as const;
  const details = Object.fromEntries(
    fields.filter((key) => data[key] !== undefined).map((key) => [key, data[key]]),
  );
  return {
    name: data.name,
    categoryId: data.relation_id,
    type: data.type,
    position: data.order,
    details: details as JsonObject,
  };
}
