/**
 * 图层类型枚举
 */
export enum LayerType {
  IMAGE = "image",
  TEXT = "text",
  PARAGRAPH = "paragraph",
  COLOR = "color",
  GROUP = "group",
  OPTION = "option",
  PRODUCT = "product",
  MUSIC = "music",
  CALENDAR = "calendar",
  NEON = "neon",
}

/**
 * 字体类型枚举
 */
export enum FontType {
  /** 系统字体*/
  SYSTEM_FONT = 1,
  /** 自定义字体*/
  CUSTOM_FONT,
  /** 谷歌字体*/
  GOOGLE_FONT,
}

/**
 * 图层对齐类型
 */
export enum AlignTypes {
  TOP,
  BOTTOM,
  LEFT,
  RIGHT,
  HORIZONTAL,
  VERTICAL,
}

/**
 * 文本输入类型
 */
export enum TextInputType {
  /** 普通文本输入框（允许任意字符）*/
  NORMAL = 1,
  /** 数字输入框（仅允许数字）*/
  NUMBER,
  /** 日期选择器*/
  DATE,
  /** 英文输入框（只允许英文字母）*/
  ENGLISH,
}

/**
 * 颜色选项
 */
export enum ColorOption {
  COLOR_CATEGORY = 1,
  COLOR_PICKER,
  MULTICOLOR_CATEGORY,
}

/**
 * 图片图层个性化选项
 */
export enum ImageLayerOption {
  /** 不显示 */
  NO = 0,
  /** 剪贴画 */
  CLIPART = 1,
  /** 剪贴画组 */
  CLIPART_GROUP = 2,
  /** 图片上传 */
  UPLOAD_PHOTO = 3,
  /** 图层共享 */
  SHARE_LAYER = 4,
  /** 地图 */
  MAP = 5,
  /** 图片文本 */
  IMAGE_TEXT = 6,
}

/**
 * 图片文本排列方向
 */
export enum ImageTextDirection {
  LTR = "ltr",
  RTL = "rtl",
  TTB = "ttb",
  BTT = "btt",
}
