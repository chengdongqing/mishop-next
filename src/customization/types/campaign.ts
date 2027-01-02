import type { MockupSampleRegion } from "@/modules/customization/mockup-sample";
import { IArtwork } from "@pod/types/artwork";
import { BoundingRect, OriginX, OriginY, Point, Position } from "@pod/types/common";
import { IProductDetail, IProductSku, IProductSkuPrice } from "@pod/types/product";
import { IResourceCategory } from "@pod/types/resource";

/**
 * 营销活动模型
 * 列表用
 */
export interface IListCampaign {
  id: number;
  name: string;
  status: string;
  update: string;
  updatetime_text: string;
  activity_model: string[];
  activity_model_count: number;
  fullurl: string;
  product_url: string;
  product_id: number;
}

/**
 * 营销活动模型
 * 详情用
 */
export interface ICampaign {
  id: number;
  name: string;
  status: string;
  update: string;
  createtime: number;
  updatetime: number;
  createtime_text: string;
  updatetime_text: string;
  products: ICampaignProduct[];
  config?: ITemplateSkuConnection[];
  has_preview_btn?: 0 | 1;
  thumbnail_preview_enabled?: 0 | 1;
  preview_image_quality?: number;
  available_products_title?: string;
  open_by_drawer?: 0 | 1;
  additional_products?: IResourceCategory[];
}

export interface ITemplateSkuConnection {
  tid: number;
  name: string;
  skus: number[];
}

export interface ICampaignProduct {
  product_id: number;
  product_title: string;
  images: ICampaignProductImage[];
  print: ICampaignPrintArea[];
  artwork_sku_connection?: 0 | 1;
  template_sku_connection?: ITemplateSkuConnection[];

  // ----临时属性
  id: number;
  detail: IProductDetail;
  artworks: IArtwork[];
  skuList: IProductSku[];
  skuPrice: IProductSkuPrice[];
}

/**
 * 活动打印区域模型
 */
export interface ICampaignPrintArea {
  id: number;
  print_id: number | string;
  name: string;
  weight: number | string;
  height: number | string;
  sort: number | string;
  template_id: number;
  template_config: IArtwork;
  template_config_file?: string;
  activity_id: number;
  preview_image: string;
  template_name: string;
  sku_ids?: number[];
}

/**
 * 商品图片模型
 */
export interface ICampaignProductImage {
  id: number;
  image?: string;
  image_url: string;
  sku_ids?: string;
  config?: Partial<ICampaignProductImageConfig>[];
  layers?: ICampaignLayer[];
  background_color?: string;
}

/**
 * 商品图片配置模型
 */
export interface ICampaignProductImageConfig {
  id: number;
  weight: number;
  height: number;
  image_id: number;
  json: {
    originX?: OriginX;
    originY?: OriginY;
    left: number;
    top: number;
    width: number;
    height: number;
    scaleX: number;
    scaleY: number;
    angle: number;
    opacity: number;
    src: string;
    artwork_id?: number;
    sample_region?: MockupSampleRegion;
    mask_enabled?: boolean;
    mask_position?: Position;
    perspective_enabled?: boolean;
    perspective_transform?: IPerspectiveTransform;
  };
  location_x: number;
  location_y: number;
  name: string;
  rotate: string;
  show: string;
  sort: string;
  type: string;
  value: number;
  createtime: number;
  updatetime: number;
}

/**
 * 营销活动图层模型
 */
export interface ICampaignLayer {
  id: number;
  title: string;
  visible: boolean;
  type: "print" | "image";
  url: string;
  artwork_id?: number;
  sample_region?: MockupSampleRegion;
  /** Transient full-design frame while selecting a source region. Never serialized. */
  sample_editing?: { rect: BoundingRect; mask: Position };
  nativeImageWidth?: number;
  nativeImageHeight?: number;
  rect: BoundingRect;
  opacity?: number;
  mask_enabled?: boolean;
  mask_editing?: boolean;
  mask_position?: Position;
  perspective_enabled?: boolean;
  perspective_editing?: boolean;
  perspective_transform?: IPerspectiveTransform;
}

/**
 * 透视坐标点模型
 */
export interface IPerspectiveTransform {
  curvature?: number;
  bendTop?: number;
  bendBottom?: number;
  bl: Point;
  br: Point;
  tl: Point;
  tr: Point;
}
