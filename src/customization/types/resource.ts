import { ResourceCategory, ResourceDisplayType, ResourceType } from "@pod/enums/resource";

/**
 * 资源类别模型
 */
export interface IResourceCategory {
  id: number;
  name: string;
  pid?: number;
  thumb_image: string;
  thumb_image_url: string;
  type: ResourceDisplayType;
  isLeaf: boolean; // 是否为树的叶子节点（没有子级）
  has_child?: boolean;
  children: IResourceCategory[];
  children_type: string;
  category_type: ResourceCategory;
  create_time: number;
  create_time_text: string;
  json: {
    // 下拉列表缩略图显示
    showThumbnails: string;
    // 下拉列表的占位符文本
    placeholder: string;
    // 悬停时显示选项名称
    switch: string | boolean;
  };
  list: IResource[];
}

/**
 * 资源模型
 */
export interface IResource {
  id: number;
  name: string;
  width: string;
  height: string;
  image: string;
  image_url: string;
  thumb_image: string;
  thumb_image_url: string;
  origin_image: string;
  color: string;
  type: ResourceType;
  material?: import("@pod/utils/artwork/material").Material;
  order: number;
  relation_id: number;
  list?: IResource[];
  origin_name?: string;
  product_id?: number;
  sku_id?: number;
  sku_price?: string;
  currency_symbol?: string;
  product_name?: string;
  product_sku_text?: string;
  product_sku?: string;
  map_style_url?: string;
}

/**
 * 简化资源类别模型
 */
export type SimpleResourceCategory = Pick<IResourceCategory, "id" | "name" | "type" | "json">;

/**
 * 悬浮框类型
 */
export type TooltipType = "0" | "1" | "2";
