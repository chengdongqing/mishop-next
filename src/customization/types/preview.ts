import { IArtworkLayer } from "@pod/types/artwork";
import { IResource, IResourceCategory, TooltipType } from "@pod/types/resource";
import type { CSSProperties } from "react";

/**
 * 表单项组模型
 */
export interface IFormGroup {
  // 唯一标识
  key: string;
  // 关联的图层对象
  layer: IArtworkLayer;
  // 是否共享其它图层
  withSharedLayer?: boolean;
  // 图层id
  layerId: number;
  // 图层layer_id
  layer_id: number;
  // 依赖的开关的key
  depKey?: string;
  // 条件设置中指定的图层
  condition_layer_id?: number | null;
  // 条件设置中指定的图层的指定值
  condition_target_ids?: number[];
  // 描述文字
  label?: string;
  // 是否必填
  required: boolean;
  // 表单子项
  children: IFormItem[];
  // 额外的信息
  extra?: string;
}

/**
 * 表单项类型
 */
export type IFormItemType =
  | "switch"
  | "input"
  | "textarea"
  | "numberInput"
  | "date"
  | "color"
  | "select"
  | "radio"
  | "imageSelect"
  | "colorSelect"
  | "imageUpload"
  | "songSelect"
  | "locationPicker";

/**
 * 表单项模型
 */
export interface IFormItem {
  // 唯一标识
  key: string;
  // 表单类型
  type: IFormItemType;
  // 描述文字
  label?: string;

  updateLayer(value: unknown, stopMultipleControl?: boolean): Promise<void> | void;

  updateByIndex?(index: number): void;

  // 开关
  switch?: {
    // 描述文字
    label: string;
  };

  // 占位文字
  placeholder?: string;
  // 值（输入的/选择的）
  value?: unknown;
  // 默认值（不变）
  defaultValue?: unknown;
  // 实际值（实际被应用的）
  appliedValue?: unknown;
  // 子级的可选项
  childrenOptions?: IResource[];
  // 子级的选中的值
  childrenValue?: unknown;

  // select/imageSelect/radio/colorSelect 共用
  select?: {
    // 可选项
    options: IResource[] | IResourceCategory[];
    // 是否为下拉列表模式
    dropdownMode?: boolean;
    // 是否显示提示文字
    showTooltip?: boolean;
    // 提示类型
    tooltipType?: TooltipType;
    // 下拉列表缩略图显示
    showThumbnails?: string;
    // 是否允许取消选中
    allowUnselect?: boolean;
  };

  // input/numberInput/textarea/color/neon 共用
  input?: {
    // 大小写限制
    transform?: "uppercase" | "lowercase" | "capitalize" | "none";
    // 内容方向
    direction?: NonNullable<CSSProperties["direction"]>;
    // 字符数限制
    limit?: number;
    // 行数限制
    lineLimit?: number;
    // 前缀
    prefix?: string;
    // 后缀
    suffix?: string;
    // 最大值
    max?: number | null;
    // 最小值
    min?: number | null;
    // 日期格式
    dateFormat?: string;
    // 允许输入表情
    allowEmoji?: boolean;
    // 仅允许输入英文
    englishOnly?: boolean;
    // 自定义正则
    customRegex?: RegExp;
    // 说明文字
    remark?: string;
    // 最小行数
    minRows?: number;
  };

  // 图片上传
  upload?: {
    // 启用裁剪
    cropEnabled: boolean;
    // 重新定位
    repositionEnabled: boolean;
  };
}

/**
 * 图层表单模型
 */
export interface ILayerForm {
  /**
   * 是否共享其它图层的配置
   */
  readonly withSharedLayer: boolean;
  /**
   * 表单标题
   */
  readonly label: string;
  /**
   * 是否必填
   */
  readonly isRequired: boolean;
  /**
   * 表单项key前缀
   */
  readonly keyPrefix: string;

  /**
   * 创建表单组
   */
  create(): IFormGroup[] | Promise<IFormGroup[]>;
}
