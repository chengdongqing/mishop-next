/**
 * 商品模型
 * 列表用
 */
export interface IListProduct {
  id: number;
  category_ids: string;
  category_name: string;
  content: string;
  fullurl: string;
  image: string;
  image_url: string;
  images: string;
  images_arr: string[];
  images_cdn_arr: string[];
  marketing_size_guide_id: number;
  original_price: string;
  price: string;
  seotitle: string;
  status: string;
  status_text: string;
  stock_text: number;
  title: string;
  type: string;
  type_text: string;
  createtime: number;
  updatetime: number;
  updatetime_text: string;
}

/**
 * 商品模型
 * 详情用
 */
export interface IProduct {
  skuList: IProductSku[];
  skuPrice: IProductSkuPrice[];
  detail: IProductDetail;
  imageList: {
    id: number;
    origin_url: string;
    image_url: string;
  }[];
}

export interface IProductSku {
  id: number;
  name: string;
  image: string;
  pid: number;
  product_id: number;
  weigh: number;
  children: IProductSku[];
}

/**
 * 商品详情模型
 */
export interface IProductDetail {
  id: number;
  type: string;
  title: string;
  subtitle: string;
  supplier: string;
  spu: string;
  status: string;
  audit_status: string;
  audit_reject_times: number;
  auto_shelves_after_audit: number;
  is_tax: string;
  weigh: number;
  category_ids: string;
  product_tag_ids: string;
  product_tag_names: string;
  image: string;
  images: string[];
  params: unknown[];
  content: string;
  price: string;
  original_price: string;
  is_sku: number;
  likes: number;
  views: number;
  sales: number;
  size_country: string;
  size_guide: string;
  marketing_size_guide_id: number;
  show_sales: number;
  service_ids: string;
  shipping_type: string;
  shipping_ids: string;
  is_custom: number;
  custom_config: {
    img_tips: string;
    text_tips: string;
  };
  draft_product_id: number;
  seotitle: string;
  keywords: string;
  description: string;
  path: string;
  is_tob_sku: number;
  product_topic_style: number;
  createtime: number;
  updatetime: number;
  deletetime: number | null;
  is_custom_plus: number;
  show_deleted_sku: number;
  stock: number;
  lack_sales: number;
  track_num: number;
  cost_price: string;
  sn: string;
  weight: string;
  type_text: string;
  status_text: string;
  stock_text: number;
  url: string;
  fullurl: string;
  updatetime_text: string;
  deletetime_text: string;
  category_name: string;
  image_url: string;
}

/**
 * 商品规格价格模型
 */
export interface IProductSkuPrice {
  id: number;
  product_id: number;
  product_sku_ids: string;
  product_sku_text: string[];
  weigh: number;
  image: string;
  image_url: string;
  stock: number;
  sales: number;
  sn: string;
  weight: string;
  price: string;
  original_price: string;
  cost_price: string;
  status: string;
  lack_sales: number;
  track_num: number;
  is_disabled: number;
  stock_text: number;
  createtime: number;
  updatetime: number;
}
