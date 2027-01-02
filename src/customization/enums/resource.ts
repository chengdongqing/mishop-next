/**
 * 资源类别枚举
 */
export enum ResourceCategory {
  /** 剪贴画类别*/
  CLIPART_CATEGORY = "clipart_category",
  /** 附加选项类别 */
  ADDITIONAL_OPTIONS = "additional_options",
  /** 附加商品类别 */
  ADDITIONAL_PRODUCTS = "additional_products",
  /** 地图样式类别 */
  MAP_STYLES = "map_styles",
  /** 颜色类别*/
  COLOR_CATEGORY = "color_category",
  /** 彩色类别*/
  MULTICOLOR_CATEGORY = "multicolor_category",
  /** 字体类别*/
  FONT_CATEGORY = "font_category",
  MATERIAL_CATEGORY = "material_category",
}

/**
 * 资源类型枚举
 */
export enum ResourceType {
  /** 图片类型*/
  IMAGE = "image",
  /** 颜色类型*/
  COLOR = "color",
  /** 彩色类型*/
  MULTICOLOR = "multicolor",
  /** 字体类型*/
  FONT = "font",
  MATERIAL = "material",
  /** 附加选项类型*/
  ADDITION = "addition",
  /** 附加商品类型*/
  PRODUCT = "product",
  /** 地图样式类型 */
  MAP = "map",
}

/**
 * 资源显示类型
 */
export enum ResourceDisplayType {
  /** 缩略图*/
  THUMBNAIL = "1",
  /** 下拉列表*/
  DROPDOWN = "2",
  /** 按钮*/
  BUTTON = "3",
}
