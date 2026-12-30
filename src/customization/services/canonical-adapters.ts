import type { CampaignDetail, ProductDto, ProductVariant } from "@pod/contracts/api/v1";
import type {
  ICampaign,
  ICampaignPrintArea,
  ICampaignProduct,
  ICampaignProductImage,
  ITemplateSkuConnection,
} from "@pod/types/campaign";
import type {
  IProduct,
  IProductDetail,
  IListProduct,
  IProductSku,
  IProductSkuPrice,
} from "@pod/types/product";
import type { IResourceCategory } from "@pod/types/resource";
import { legacyArtwork } from "./artwork-adapter.ts";

const epoch = (value: string | null) => (value ? Math.floor(new Date(value).getTime() / 1000) : 0);
const dateText = (value: string | null) =>
  value ? new Date(value).toLocaleString("zh-CN", { hour12: false }) : "";
const status = (enabled: boolean) => (enabled ? "1" : "0");
const flag = (value: boolean | undefined): 0 | 1 | undefined =>
  value === undefined ? undefined : value ? 1 : 0;

/** Canonical wire fields become existing component-facing product shapes.
 * Explicitly preserve the persisted SKU and option IDs; they are referenced
 * by campaign mockups, print areas and template-to-SKU mappings. */
export function legacyProductListItem(value: ProductDto): IListProduct {
  return {
    id: value.id,
    category_ids: "",
    category_name: "商品底版",
    content: value.description,
    fullurl: "/store",
    image: value.imageUrl,
    image_url: value.imageUrl,
    images: value.galleryUrls.join(","),
    images_arr: value.galleryUrls,
    images_cdn_arr: value.galleryUrls,
    marketing_size_guide_id: 0,
    original_price: value.price,
    price: value.price,
    seotitle: value.name,
    status: status(value.enabled),
    status_text: value.enabled ? "启用" : "停用",
    stock_text: value.stock,
    title: value.name,
    type: "normal",
    type_text: "定制商品",
    createtime: epoch(value.createdAt),
    updatetime: epoch(value.updatedAt),
    updatetime_text: dateText(value.updatedAt),
  };
}

function variantDto(value: ProductVariant, product: ProductDto, i: number): IProductSkuPrice {
  return {
    id: value.id,
    product_id: product.id,
    product_sku_ids: value.optionIds.join(","),
    product_sku_text: value.optionValues,
    weigh: i + 1,
    image: value.imageUrl || product.imageUrl,
    image_url: value.imageUrl || product.imageUrl,
    stock: value.stock,
    sales: 0,
    sn: value.sku,
    weight: "",
    price: value.price,
    original_price: value.price,
    cost_price: "0.00",
    status: status(value.enabled),
    lack_sales: 0,
    track_num: 0,
    is_disabled: value.enabled ? 0 : 1,
    stock_text: value.stock,
    createtime: epoch(product.createdAt),
    updatetime: epoch(product.updatedAt),
  };
}

export function legacyProduct(value: ProductDto, campaignId?: number): IProduct {
  const skuList: IProductSku[] = value.optionGroups.map((group) => ({
    id: group.id,
    name: group.name,
    image: group.imageUrl,
    pid: 0,
    product_id: value.id,
    weigh: group.sort,
    children: group.options.map((option) => ({
      id: option.id,
      name: option.name,
      image: option.imageUrl,
      pid: group.id,
      product_id: value.id,
      weigh: option.sort,
      children: [],
    })),
  }));
  const variants = value.variants.length
    ? value.variants
    : value.baseVariant
      ? [value.baseVariant]
      : [];
  const skuPrice = variants.map((variant, i) => variantDto(variant, value, i));
  const gallery = value.galleryUrls.length ? value.galleryUrls : [value.imageUrl];
  const detail: IProductDetail = {
    id: value.id,
    type: "normal",
    title: value.name,
    subtitle: "",
    supplier: "",
    spu: "",
    status: status(value.enabled),
    audit_status: "",
    audit_reject_times: 0,
    auto_shelves_after_audit: 0,
    is_tax: "",
    weigh: 0,
    category_ids: "",
    product_tag_ids: "",
    product_tag_names: "",
    image: value.imageUrl,
    images: gallery,
    params: [],
    content: value.description,
    price: value.price,
    original_price: value.price,
    is_sku: value.variants.length ? 1 : 0,
    likes: 0,
    views: 0,
    sales: 0,
    size_country: "",
    size_guide: "",
    marketing_size_guide_id: 0,
    show_sales: 0,
    service_ids: "",
    shipping_type: "",
    shipping_ids: "",
    is_custom: 1,
    custom_config: { img_tips: "", text_tips: "" },
    draft_product_id: 0,
    seotitle: value.name,
    keywords: "",
    description: value.description,
    path: "",
    is_tob_sku: 0,
    product_topic_style: 0,
    createtime: epoch(value.createdAt),
    updatetime: epoch(value.updatedAt),
    deletetime: null,
    is_custom_plus: 0,
    show_deleted_sku: 0,
    stock: value.stock,
    lack_sales: 0,
    track_num: 0,
    cost_price: "0.00",
    sn: value.baseVariant?.sku || "",
    weight: "",
    type_text: "定制商品",
    status_text: value.enabled ? "启用" : "停用",
    stock_text: value.stock,
    url: "/store",
    fullurl: campaignId ? `/preview?id=${campaignId}&productId=${value.id}&preview=1` : "/store",
    updatetime_text: dateText(value.updatedAt),
    deletetime_text: "",
    category_name: "商品底版",
    image_url: value.imageUrl,
  };
  return {
    detail,
    skuList,
    skuPrice,
    imageList: gallery.map((url, i) => ({
      id: value.id * 1000 + i,
      origin_url: url,
      image_url: url,
    })),
  };
}

/** The renderer's nested artwork and mockup JSON is deliberately the V1
 * renderer document. Only this adapter handles renderer-specific field names. */
export function legacyCampaign(value: CampaignDetail): ICampaign {
  const products: ICampaignProduct[] = value.products.flatMap((entry) => {
    if (!entry.product) return [];
    const product = legacyProduct(entry.product, value.id);
    const print: ICampaignPrintArea[] = entry.printAreas.map((area) => ({
      id: area.id ?? area.artworkId,
      print_id: area.printId ?? area.artworkId,
      name: area.name ?? area.artworkName ?? "",
      weight: area.width ?? area.artwork?.width ?? 0,
      height: area.height ?? area.artwork?.height ?? 0,
      sort: area.sort ?? 0,
      template_id: area.artworkId,
      activity_id: value.id,
      template_name: area.artworkName ?? area.artwork?.name ?? "",
      preview_image: area.artwork?.previewImageUrl ?? "",
      // Drafts without an embedded artwork can be fetched by artworkId.
      template_config: area.artwork
        ? legacyArtwork(area.artwork)
        : (null as unknown as ICampaignPrintArea["template_config"]),
      ...(area.skuIds && { sku_ids: area.skuIds }),
    }));
    return [
      {
        id: entry.productId,
        product_id: entry.productId,
        product_title: entry.product.name,
        detail: product.detail,
        skuList: product.skuList,
        skuPrice: product.skuPrice,
        images: entry.mockups as unknown as ICampaignProductImage[],
        print,
        artworks: [],
        artwork_sku_connection: flag(entry.variantArtworkConnectionEnabled),
        template_sku_connection: entry.variantArtworkConnections as unknown as
          | ITemplateSkuConnection[]
          | undefined,
        ...(entry.viewBackground !== undefined && {
          view_background: entry.viewBackground,
        }),
        ...(entry.viewImage !== undefined && { view_image: entry.viewImage }),
      },
    ];
  });
  return {
    id: value.id,
    name: value.name,
    status: status(value.published),
    update: status(value.publicationCurrent),
    createtime: epoch(value.createdAt),
    updatetime: epoch(value.updatedAt),
    createtime_text: dateText(value.createdAt),
    updatetime_text: dateText(value.updatedAt),
    products,
    has_preview_btn: flag(value.settings.previewButtonEnabled),
    thumbnail_preview_enabled: flag(value.settings.thumbnailPreviewEnabled),
    preview_image_quality: value.settings.previewImageQuality,
    available_products_title: value.settings.availableProductsTitle,
    open_by_drawer: flag(value.settings.openByDrawer),
    config: value.templateVariantConnections as unknown as ITemplateSkuConnection[] | undefined,
    additional_products: value.additionalProducts as unknown as IResourceCategory[] | undefined,
  };
}
