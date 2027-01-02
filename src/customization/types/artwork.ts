import {
  ColorOption,
  FontType,
  ImageLayerOption,
  ImageTextDirection,
  LayerType,
  TextInputType,
} from "@pod/enums/layer";
import { BaseImageProps } from "@pod/features/(admin)/artwork-editor/layers/image-group";
import { BoundingRect, OriginX } from "@pod/types/common";
import { IResourceCategory } from "@pod/types/resource";
import { LngLat, Point } from "mapbox-gl";

/**
 * 设计基础模型
 */
export interface IBasicArtwork {
  id: number;
  name: string;
  preview_image: string;
  thumb_image?: string;
  /** Optional server timestamps, in epoch seconds. */
  createtime?: number;
  updatetime?: number;
  status: string | null;
  publish: boolean;
  type: string;
  update: boolean;
  width: number;
  high: number;
  style: string;
}

/**
 * 设计完整模型
 */
export interface IArtwork extends IBasicArtwork {
  clipart_categories: IResourceCategory[];
  img_pool?: string[];
  templates: IArtworkTemplate[];
  simple_templates?: IArtworkTemplate[];
  plan_config: {
    materialLight?: import("@pod/utils/artwork/material").Lighting;
    type: number;
    title: string;
    placeholder: string;
  };
}

/**
 * 模板模型
 */
export interface IArtworkTemplate {
  id: number;
  tid: number;
  name: string;
  thumb_image?: string;
  thumb_image_url?: string;
  custom_price?: number | string;
  currency_symbol?: string;
  total_price?: string;
  layers: IArtworkLayer[];
  sort: string | number;
}

/**
 * 图层模型
 */
export interface IArtworkLayer {
  id: number;
  layer_id: number;
  title: string;
  index_layer: number;
  index_preview: number;
  visible: boolean;
  selectable: boolean;
  type: LayerType;
  pid: number;
  url?: string;
  // 原始图片地址，url字段的值可能被替换，想恢复时取这里
  __url?: string;
  property: Partial<IArtworkLayerProperty>;
  tools: IArtworkLayerTools;
  multiple_control?: IArtworkLayerMultipleControl[];
  createtime?: number;
  updatetime?: number;
  collapsed?: boolean;

  // 当前上传的图片
  __uploaded_url?: string;
  /** Opaque authenticated buyer upload, never an arbitrary resource URL. */
  __nativeUploadId?: string;
  // 上传发生的错误
  __upload_error?: string;
  // 专辑封面图片(音乐图层专用，在清除上传的图片后要显示专辑图片取这里)
  __album_url?: string;
  // 是否已更新图片（图层共享用到）
  __image_updated?: boolean;

  // 表单缓存
  __cached_form_items?: Record<string, unknown>;
}

export interface IArtworkLayerMultipleControl {
  group_id: number;
  type: MultipleControlType;
  visible?: boolean;
}

export type MultipleControlType =
  | "font" // 字体
  | "text" // 文本
  | "image" // 图片
  | "color"; // 颜色

/**
 * 图层属性模型
 */
export interface IArtworkLayerProperty {
  fixedMaterial?: { enabled: boolean };
  materialSelectCategory?: { value: number | null; selectID: number | null };
  // 条件控制
  condition: Partial<{
    // 类型：1.基础 2.高级
    type: 1 | 2;

    // 基础设置
    layer: Partial<{
      value: number | null;
      valueType: LayerType;
      valueTargetIds: number[];
    }>;
    // 首次显示
    loadOn: boolean;

    // 高级设置
    layers: {
      action: "show" | "hide";
      options: ILayerConditionOption[];
    };
  }>;

  // 图片相关
  clipart: Partial<{
    title: string;
    requiredOn: boolean;
    category: Partial<{
      value: number;
      valueCategoryId: number | null;
      valueDefault: number | null;
    }>;
  }>;
  clipartGroup: Partial<{
    title: string;
    requiredOn: boolean;
    tooltip: boolean;
    placeholder: string;
    group: Partial<{
      value: number;
      valueCategoryId: number | null;
      valueDefaultGroup: number | null;
      valueDefault: number | null;
    }>;
  }>;
  imageUpload: Partial<ImageUploadOption>;
  imageText: Partial<ImageTextOption>;
  map: Partial<MapOption>;
  individuation_image: Partial<{
    option: ImageLayerOption;
    layerToggle: boolean;
    layerDefaultEnable: boolean;
    renderToCanvas: boolean;
  }>;

  // 文本相关
  base_text: Partial<{
    text: string;
    option: number;
    scaleOn: boolean;
    fixedWidth: number;
    backgroundEnabled: boolean;
    backgroundUrl: string;
    /** 是否开启从其它图层填充值 */
    populateEnabled: boolean;
    /** 关联的自动填充值的图层id */
    populateLayerId: number;
    /** 要填充的值 */
    populateValues: string;
  }>;
  individuation_text: Partial<{
    title: string;
    requiredOn: boolean;
    layerToggleOn: boolean;
    option: number;
    inputType: TextInputType;
    inputParse: number;
    allowEmoji: boolean;
    inputLimit: number | null;
    presuffixAuto: boolean;
    inputColorChangeOn: boolean;
    colorOption: number;
    colorTitle: string;
    colorSelectCategory: Partial<IColorSelectCategory>;
    multicolorSelectCategory: Partial<IColorSelectCategory>;
    inputMaterialChangeOn: boolean;
    materialTitle: string;
    materialSelectCategory: { value: number | null; selectID: number | null };
    inputFontChangeOn: boolean;
    fontTitle: string;
    frontText: string;
    suffixText: string;
    fontSelectCategory: Partial<IFontSelectCategory>;
    layerDefaultEnable: boolean;
    placeholder: string;
    remark: string;
    textDataFormat: string;
    numberMax: number | null;
    numberMin: number | null;

    priceOn: boolean;
    characterFreeLimit: number;
    characterPrice: number;
  }>;

  // 段落
  base_paragraph: Partial<{
    text: string;
    backgroundEnabled: boolean;
    backgroundUrl: string;
    verticalAlign: "top" | "middle";
  }>;
  individuation_paragraph: Partial<{
    layerToggleOn: boolean;
    layerDefaultEnable: boolean;
    rightToLeft: boolean;
    option: number;
    title: string;
    placeholder: string;
    remark: string;
    inputParse: number;
    allowEmoji: boolean;
    inputLimit: number | null;
    inputLineLimit: number | null;
    presuffixAuto: boolean;
    frontText: string;
    suffixText: string;
    inputWordWrapOn: boolean;
    inputColorChangeOn: boolean;
    colorOption: ColorOption;
    colorTitle: string;
    colorSelectCategory: Partial<IColorSelectCategory>;
    inputFontChangeOn: boolean;
    fontTitle: string;
    fontSelectCategory: Partial<IFontSelectCategory>;
    requiredOn: boolean;
  }>;

  // 附加选项
  base_option: Partial<{
    /** Imported hidden fixed selection used only by canvas dependencies. */
    conditionFixed: boolean;
    text: string;
    priceOn: boolean;
    requiredOn: boolean;
    price: {
      value: IAdditionalOptionPricing[];
    };
    category: Partial<IAdditionalOptionCategory>;
  }>;

  // 附加商品
  base_product: Partial<{
    text: string;
    requiredOn: boolean;
    category: Partial<IAdditionalOptionCategory>;
  }>;

  // 色板
  base_color: Partial<{
    title: string;
    requiredOn: boolean;
    layerDefaultEnable: boolean;
    layerToggleOn: boolean;
    option: number;
    colorOption: ColorOption;
    colorTitle: string;
    colorSelectCategory: Partial<IColorSelectCategory>;
  }>;

  // 音乐
  individuation_music: Partial<{
    // 选项标题
    title: string;
    // 输入框占位文本
    placeholder: string;
    // 是否启用播放器
    playerEnabled: boolean;
    // 是否启用专辑封面
    coverEnabled: boolean;
    // 关联封面图层
    coverLayerId?: number;
    // 关联歌名图层
    titleLayerId?: number;
    // 关联歌手图层
    artistLayerId?: number;
    // 关联时长图层
    durationLayerId?: number;
    // 说明文字
    remark: string;
    // 是否必填
    requiredOn: boolean;
  }>;

  // 日历
  calendar: Partial<{
    title?: string;
    requiredOn?: boolean;
    layerToggle?: boolean;
    layerDefaultEnable?: boolean;
    layerToggleOn?: boolean;
    option?: number;
    colorOption?: ColorOption;
    selectedDate?: string | null;
    __selectedDate?: string | null;
    highlightIcon?: "custom" | "customImage" | "heart";
    customSvgContent?: string;
    customImageUrl?: string;
    // 图片是否处理为正方形
    imageIsSquare?: boolean;
    // 日期是否居中显示
    dateCentered?: boolean;
    // 图标缩放比例
    iconScale?: number;
    // 图标垂直偏移
    iconOffsetY?: number;
    // 个性化设置开关
    personalization?: 0 | 1;
    // 高亮图标开关
    highlightEnabled?: boolean;
    // 本地化
    locale?: string;
    // 一周的第一天 (0: 周日, 1: 周一)
    firstDayOfWeek?: number;
    // 星期名称显示方式 (0: 简写如"日", 1: 缩写如"周日")
    weekdayDisplayType?: number;
    // 文本大小写设置 (0: 原始大小写, 1: 大写, 2: 首字母大写, 3: 小写)
    textCase?: number;
    // 文本方向设置 - 保留但不使用
    textRightToLeft?: boolean;
    // 字母反向（月份和星期文字反转）
    reverseLetters?: boolean;
    // 日历模块显示控制开关（可选兼容字段）
    moduleToggle?: boolean;
    // 日历模块默认是否显示（可选兼容字段）
    moduleDefaultEnable?: boolean;
    // 隐藏日期选择控制
    hideDateSelection?: boolean;

    // 颜色个性化设置
    inputColorChangeOn?: boolean;
    colorTitle?: string;
    colorSelectCategory?: Partial<IColorSelectCategory>;

    // 字体个性化设置
    inputFontChangeOn?: boolean;
    fontTitle?: string;
    fontSelectCategory?: Partial<IFontSelectCategory>;

    iconColor?: string;
  }>;

  // 霓虹灯
  neon: Partial<{
    title: string;
    text: string;
    placeholder: string;
    inputFontChangeOn: boolean;
    fontTitle: string;
    fontCategory: number;
    fontDefaultId: number | null;
    colors: BaseImageProps<number>[];
    inputColorChangeOn: boolean;
    colorTitle: string;
    colorCategory: number;
    inputLimit: number | null;
    requiredOn: boolean;
    remark: string;

    priceOn: boolean;
    characterPriceOn: boolean;
    characterFreeLimit: number;
    characterPrice: number;
    colorPriceOn: boolean;
    colorPriceMap: Record<number, number>;

    __colorCategory: number;
  }>;

  // 图层共享
  anotherLayer: Partial<{
    layer: number | null;
  }>;
}

export interface ImageEffect {
  id: string;
  name: string;
  status: number;
  price: number;
  action: string;
  typeCode: string;
  loadTime: number;
  disabled?: boolean;
  thumbnail?: string;
  list?: ImageEffect[];
}

export interface ImageUploadOption {
  title: string;
  uploadRemark: string;
  useCutOut: boolean;
  requiredOn: boolean;
  // 上传处理
  type:
    | 1 // 直接上传
    | 2 // 启用裁剪
    | 3; // 启用重新定位
  // 最小大小
  minimumSize: {
    enabled: boolean;
    minWidth?: number;
    minHeight?: number;
  };
  // 设置上传样式
  uploadStyle: {
    enabled: boolean;
    type:
      | 1 // 资源库
      | 2; // 上传
    libraryImageUrl?: string;
    uploadImageUrl?: string;
  };
  // 自定义形状
  customShape: {
    enabled: boolean;
    type:
      | 1 // 资源库
      | 2; // 上传
    uploadShapeUrl?: string;
    libraryShapeUrl?: string;
  };
  imageEffectSet: {
    // 图像效果（列表）
    imageEffectList: ImageEffect[];
    // 图像效果（actions）
    imageEffects: string[];
    // 图像效果（原图）
    original_img_url: string;
  };
}

/**
 * 地图配置项
 */
export interface MapOption {
  /** 选项标题 */
  title: string;
  /** 输入框占位文字 */
  placeholder: string;
  /** 默认经纬度 */
  latLng: string;
  /** 默认缩放级别 */
  zoom: number;
  /** 默认地图样式路径 */
  styleURL: string;
  /** 是否允许用户修改地图样式 */
  allowChangeStyle: boolean;
  /** 选择样式的选项标题 */
  styleTitle: string;
  /** 样式类别ID */
  styleCategoryId: number;
  /** 当前样式类别下的默认值 */
  styleCategoryDefaultValue: number | null;
  /** 是否在地图弹窗上显示遮罩 */
  showOverlayOnEditor: boolean;
  /** 是否显示标记图标 */
  showMarker: boolean;
  /** 标记图标访问地址 */
  markerIcon: string;
  /** 标记图标宽度 */
  markerWidth: number;
  /** 标记图标高度 */
  markerHeight: number;
  /** 说明文字 */
  remark: string;
  /** 是否必填 */
  required: boolean;
  /** 位置快照 */
  snapshot: string;
  /** 宽高比 */
  aspectRatio: number;

  /** 当前选择的地址信息 */
  __place: PlaceInfo;
  /** 原始地图样式备份 */
  __styleURL: string;
  /** 当前选择的样式名称 */
  __styleName: string;
}

/**
 * 图片文本配置项
 */
export interface ImageTextOption {
  /** 选项标题 */
  title: string;
  /** 提示文字 */
  placeholder: string;
  /** 默认值 */
  defaultValue: string;
  /** 剪贴画类别id */
  clipartCategoryId: number;
  /** 字数限制 */
  limit: number | null;
  /** 排列方向 */
  direction: ImageTextDirection;
  /** 图片间距 */
  spacing: number;
  /** 说明文字 */
  remark: string;
  /** 是否必填 */
  required: boolean;

  /** 当前输入的值 */
  __value: string;
  /** 当前字符图片数组 */
  __char_urls: string[];
}

export interface ILayerConditionOption {
  id: number;
  watch_option?: number;
  desired_value?: number[] | string;
  combination_operator?: "and" | "or";
  valueType?: LayerType;
}

export interface IAdditionalOptionCategory {
  value: number;
  valueDefault: number | null;
}

export interface IAdditionalOptionPricing {
  id: number;
  name: string;
  price: number;
}

export interface IFontSelectCategory {
  selectID: number | null;
  value: number | null;
}

export interface IColorSelectCategory {
  selectID: number | null;
  value: number | null;
}

/**
 * 图层工具栏模型
 */
export interface IArtworkLayerTools extends BoundingRect {
  // 3D变换矩阵
  matrix3d?: string;
  // 颜色
  fill?: string;
  // 边框
  border?: string;
  // 边框宽度
  borderWidth?: number;
  // 不透明度
  opacity?: number;

  // 文本
  fontFamily?: string; // 字体
  fontFamilyDiyID?: number; // 自定义字体的id
  fontFamilySysID?: number; // 系统字体的id
  googleFontFamily?: string; // 谷歌字体
  googleFontVariant?: string; // 谷歌字体的变体
  fontSize?: number; // 字体大小
  fontSizeMode?: "auto" | "fixed"; // wrapped text: fit box or explicitly capped
  textInkOffsetX?: number; // local glyph alignment inset for measured one-line text
  fontType?: FontType; // 字体类型
  fontUrl?: string;
  text?: string;
  textAlign?: OriginX;
  lineHeight?: number;
  fixedWidth?: number;

  // 描边
  strokeEnable?: boolean;
  strokeWidth?: number;
  stroke?: string;

  // 曲线
  curveEnable?: boolean;
  curveRadius?: number;

  // 倾斜
  skewEnable?: boolean;
  skewX?: number;
  skewY?: number;

  // 文字间距
  letterSpacing?: number;

  // 水平翻转
  flipX?: boolean;
  // 垂直翻转
  flipY?: boolean;

  // 阴影
  shadowEnabled?: boolean;
  shadowFollowLight?: boolean;
  shadowDistance?: number;
  /** Independent world-space light and baseline projection for this shadow. */
  shadowLighting?: import("@pod/utils/artwork/material").Lighting & { distance: number };
  material?: import("@pod/utils/artwork/material").Material;
  shapeKind?: import("render-lattice/core").ShapeKind;
  shadowColor?: string;
  shadowBlur?: number;

  // 重新定位数据
  clipart_reposition?: BoundingRect;
  grouped_reposition?: Record<number, BoundingRect>;

  // 当前预览的重新定位数据
  __reposition?: BoundingRect;
  // 当前预览的字体大小
  __fontSize?: number;

  __width?: number;
  __height?: number;
  __left?: number;
  __top?: number;
  __angle?: number;

  __fontUrl?: string;
  __fontFamily?: string;
  __fill?: string;
}

export interface IArtworkSong {
  id: number | string;
  source?: "musicbrainz" | "manual";
  recording_id?: string;
  release_id?: string;
  track_id?: string;
  // 歌名
  name: string;
  // 歌手
  artists: string;
  // The album/release title is metadata, not an image URL.
  album_name?: string;
  release_date?: string;
  // 专辑图地址
  album?: string;
  // 专辑图缩略图
  albumThumbnail?: string;
  // 时长
  duration_ms: number | null;
  // 试听地址
  preview_url?: string;
  // 唯一id
  uri: string;
  selection_token?: string;
  // 扩展地址
  external_urls?: {
    // 歌曲访问地址
    spotify: string;
  };
}

/**
 * 已保存的图片模型
 */
export interface IArtworkImage {
  id: number;
  name: string;
  width: string;
  height: string;
  image: string;
  image_url: string;
  createtime: number;
  create_time_text: string;
  updatetime: number;
  update_time_text: string;
}

export interface IEditorClipartReposition {
  key: string;
  layerId: number;
  categoryId: number;
  isGroup: boolean;
  clipartUrl: string;
  zIndex: number;
}

/**
 * mapbox搜索结果子项
 */
export interface MapboxSearchPlace {
  id: string;
  /** 经纬度 */
  center: [number, number];
  /** 地址标题 */
  text: string;
  /** 地址详情 */
  place_name: string;
  /** 地址类型 */
  place_type: string[];
  /** 推荐缩放级别（后期判断） */
  zoom: number;
}

/**
 * 选择的位置信息
 */
export interface PlaceInfo {
  /** 地图中心点 */
  center?: LngLat;
  /** 标记点位置 */
  marker?: LngLat;
  /** 标记点经过墨卡托投影后的像素位置 */
  markerPixelPos?: Point;
  /** 缩放级别 */
  zoom?: number;
  /** 地址名称 */
  title?: string;
  /** 地址详情 */
  place?: string;
}
