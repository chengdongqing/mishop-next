import * as rpc from "./rpc-actions";
import type { ResourceRecord, AssetResult } from "@pod/contracts/api/resources";
import { pageParams, resourcePage, legacyResource, removeResource } from "./resource-adapter";
import {
  IArtwork,
  IArtworkCategory,
  IArtworkImage,
  IArtworkSong,
  IBasicArtwork,
  ImageEffect,
} from "@pod/types/artwork";
import { requestRpc, Page, PageRequest } from "@pod/utils/request";
import type {
  ArtworkDetail,
  ArtworkInput,
  JsonObject,
  ArtworkSummary,
  CategoryDto,
  PageResult,
} from "@pod/contracts/api/v1";
import { legacyArtwork, legacyArtworkSummary, legacyArtworkCategory } from "./artwork-adapter";
import type { MusicCatalogInfo } from "@pod/utils/music-metadata";

/**
 * 查询设计类别树
 */
export function fetchArtworkCategoryTree() {
  return requestRpc<CategoryDto[], IArtworkCategory[]>(
    () => rpc.listArtworkCategories({}),
    (items) => items.map(legacyArtworkCategory),
  );
}

/**
 * 删除设计类别
 */
export function deleteArtworkCategory(id: number) {
  return requestRpc<{ id: number }, boolean>(
    () => rpc.deleteArtworkCategory({ params: { id: id } }),
    () => true,
  );
}

/**
 * 创建设计类别
 */
export function createArtworkCategory(data: Partial<IArtworkCategory>) {
  return requestRpc<CategoryDto, IArtworkCategory>(
    () =>
      rpc.createArtworkCategory({
        body: { name: data.name, parentId: data.pid ? Number(data.pid) : null },
      }),
    legacyArtworkCategory,
  );
}

/**
 * 修改设计类别
 */
export function modifyArtworkCategory(data: Partial<IArtworkCategory>) {
  return requestRpc<CategoryDto, IArtworkCategory>(
    () =>
      rpc.updateArtworkCategory({
        params: { id: data.id },
        body: {
          ...(data.name !== undefined && { name: data.name }),
          ...(data.pid !== undefined && {
            parentId: data.pid ? Number(data.pid) : null,
          }),
        },
      }),
    legacyArtworkCategory,
  );
}

export interface ArtworkRequest extends PageRequest {
  name: string;
  category_id?: number;
  status: string;
}

/**
 * 分页查询设计列表
 */
export function fetchArtworkPageable(data: Partial<ArtworkRequest> = {}) {
  const sortMap: Record<string, string> = {
    id: "id",
    name: "name",
    createtime: "createdAt",
    updatetime: "updatedAt",
  };
  const statusMap: Record<string, string> = {
    "0": "draft",
    "1": "active",
    to_be_updated: "needsUpdate",
  };
  const category = Number(data.category_id);
  const params = {
    ...(data.name !== undefined && { search: data.name }),
    ...(Number.isSafeInteger(category) && category > 0 && { categoryId: category }),
    ...(data.status &&
      Object.hasOwn(statusMap, data.status) && {
        status: statusMap[data.status],
      }),
    page: Math.max(1, Math.min(1_000_000, Math.floor(Number(data.page) || 1))),
    pageSize: Math.min(500, Math.max(1, Math.floor(Number(data.limit) || 500))),
    ...(data.orderBy && Object.hasOwn(sortMap, data.orderBy) && { sort: sortMap[data.orderBy] }),
    ...(data.orderType && { direction: data.orderType }),
  };
  return requestRpc<PageResult<ArtworkSummary>, Page<IBasicArtwork>>(
    () => rpc.listArtworks({ query: params }),
    (result) => ({
      rows: result.items.map(legacyArtworkSummary),
      total: result.total,
    }),
  );
}

/**
 * 删除设计
 */
export function deleteArtwork(id: number) {
  return requestRpc<{ id: number }, boolean>(
    () => rpc.deleteArtwork({ params: { id: id } }),
    () => true,
  );
}

/**
 * 复制设计
 */
export function cloneArtwork(id: number) {
  return requestRpc<ArtworkDetail, IBasicArtwork>(
    () => rpc.cloneArtwork({ params: { id: id } }),
    legacyArtworkSummary,
  );
}

/**
 * 导出设计
 */
export function exportArtwork(id: number) {
  return requestRpc<{ name: string; content: string }, { name: string; content: string }>(
    () => rpc.getArtworkExport({ params: { id: id } }),
    (value) => value,
  );
}

/** 导入设计文件 */
export function importArtwork(data: FormData) {
  const canonical = new FormData();
  for (const [previous, current] of [
    ["file", "file"],
    ["category", "categoryId"],
    ["enable_translation", "enableTranslation"],
    ["source_lang", "sourceLanguage"],
    ["target_lang", "targetLanguage"],
  ]) {
    const value = data.get(previous);
    if (value !== null) canonical.set(current, value);
  }
  return requestRpc<
    { id: number; mode: "synchronous" | "asynchronous" },
    { import_id: number; import_way: "synchronous" | "asynchronous" }
  >(
    () => rpc.createArtworkImport({ form: canonical }),
    (value) => ({
      import_id: value.id,
      import_way: value.mode,
    }),
  );
}

/** 查询导入进度 */
export function fetchImportProgress(data: { import_id: number }) {
  return requestRpc<{ status: string }, { status: string }>(
    () => rpc.artworkImportStatus({ params: { id: data.import_id } }),
    (value) => value,
  );
}

export type ArtworkCreationRequest = Omit<IArtwork, "clipart_categories">;

/** Convert the existing editor document to the stable API boundary.
 * Keep the complete nested renderer payload, including template/image pools. */
function artworkInput(data: ArtworkCreationRequest): ArtworkInput {
  const preview = data.preview_image;
  const thumbnail = data.thumb_image;
  return {
    name: data.name,
    categoryId: Number(data.category_id),
    width: Number(data.width),
    height: Number(data.high),
    ...(data.style && { style: data.style }),
    ...(data.type && { type: String(data.type) }),
    ...(preview &&
      (preview.startsWith("data:") ? { previewImageData: preview } : { previewImageUrl: preview })),
    ...(thumbnail &&
      (thumbnail.startsWith("data:") ? { thumbnailData: thumbnail } : { thumbnailUrl: thumbnail })),
    document: {
      version: 1,
      templates: data.templates as unknown as JsonObject[],
      ...(data.plan_config && {
        planConfig: data.plan_config as unknown as JsonObject,
      }),
      ...(data.img_pool && { imagePool: data.img_pool }),
      ...(data.simple_templates && {
        simpleTemplates: data.simple_templates as unknown as JsonObject[],
      }),
    },
  };
}

/** 创建设计 */
export function createArtwork(data: ArtworkCreationRequest) {
  return requestRpc<ArtworkDetail, IBasicArtwork>(
    () => rpc.createArtwork({ body: artworkInput(data) }),
    legacyArtworkSummary,
  );
}

/** 修改设计 */
export function modifyArtwork(data: ArtworkCreationRequest) {
  return requestRpc<ArtworkDetail, IBasicArtwork>(
    () => rpc.updateArtwork({ params: { id: data.id }, body: artworkInput(data) }),
    legacyArtworkSummary,
  );
}

/**
 * 查询设计详情
 */
export function fetchArtwork(id: number | string) {
  return requestRpc<ArtworkDetail, IArtwork>(
    () => rpc.getArtwork({ params: { id: String(id) } }),
    legacyArtwork,
  );
}

interface ArtworkImageCreationRequest {
  name: string;
  image: string;
  type: string;
}

interface ArtworkImageCreationResponse {
  id: number;
  name: string;
  width: number;
  height: number;
  image: string;
  image_url: string;
  createtime: number;
  create_time_text: string;
  updatetime: number;
  update_time_text: string;
}

/**
 * 保存已上传的图片
 */
export function createArtworkImage(data: ArtworkImageCreationRequest) {
  return requestRpc<ResourceRecord, ArtworkImageCreationResponse>(
    () => rpc.createPlanImage({ body: { name: data.name, imageUrl: data.image, type: data.type } }),
    legacyResource<ArtworkImageCreationResponse>,
  );
}

export interface ArtworkImageRequest extends PageRequest {
  name: string;
  type?: "artwork" | "campaign";
}

/**
 * 分页查询已上传的图片
 */
export function fetchArtworkImagePageable(data: Partial<ArtworkImageRequest> = {}) {
  return requestRpc<PageResult<ResourceRecord>, Page<IArtworkImage>>(
    () => rpc.listPlanImages({ query: { ...pageParams(data), type: data.type } }),
    resourcePage<IArtworkImage>,
  );
}
export function modifyArtworkImage(data: Partial<IArtworkImage>) {
  return requestRpc<ResourceRecord, IArtworkImage>(
    () =>
      rpc.updatePlanImage({
        params: { id: data.id },
        body: { name: data.name, imageUrl: data.image },
      }),
    legacyResource<IArtworkImage>,
  );
}
export function fetchImageEffectList() {
  return requestRpc<{ items: ImageEffect[] }, ImageEffect[]>(
    () => rpc.listImageEffects({}),
    (v) => v.items,
  );
}

/**
 * 处理图片效果
 *
 * @param data.File 文件
 * @param data.action 处理动作
 * @param data.source 图片来源
 * @param data.product_id 商品id
 */
export function handleImageEffect(data: {
  file: File;
  action: string[] | undefined;
  source: string;
  product_id?: string;
}) {
  const formData = new FormData();
  formData.append("file", data.file);
  data.action?.forEach((item) => formData.append("actions", item));
  return requestRpc<AssetResult, { img_url: string; fullurl?: string; original_img_url?: string }>(
    () => rpc.applyImageEffects({ form: formData }),
    (v) => ({ img_url: v.url, fullurl: v.url, original_img_url: v.originalUrl }),
  );
}
export const deleteArtworkImage = (id: number) => removeResource("plan-images", id);
export function fetchPopularSongs(signal?: AbortSignal) {
  type Result = { list: IArtworkSong[]; catalog?: MusicCatalogInfo };
  return requestRpc<{ items: IArtworkSong[]; catalog?: MusicCatalogInfo }, Result>(
    () => rpc.musicRecommendations({}),
    (v) => ({
      list: v.items,
      catalog: v.catalog,
    }),
    { signal: signal, timeout: 10000 },
  );
}

interface SearchSongResponse {
  items: IArtworkSong[];
  page_size: number;
  total: number;
  page: number;
}

/**
 * 搜索音乐
 */
export function searchSongs(
  data: { search: string; page_size: number; page: number },
  signal?: AbortSignal,
) {
  type Result = { tracks: SearchSongResponse; catalog?: MusicCatalogInfo };
  return requestRpc<
    {
      items: IArtworkSong[];
      total: number;
      page: number;
      pageSize: number;
      catalog?: MusicCatalogInfo;
    },
    Result
  >(
    () =>
      rpc.musicSearch({
        query: {
          search: data.search,
          page: data.page,
          pageSize: data.page_size,
        },
      }),
    (v) => ({
      tracks: {
        items: v.items,
        total: v.total,
        page: v.page,
        page_size: v.pageSize,
      },
      catalog: v.catalog,
    }),
    { signal: signal, timeout: 10000 },
  );
}
