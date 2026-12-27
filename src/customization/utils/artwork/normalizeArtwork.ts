import { FontType, ImageLayerOption, LayerType } from "@pod/enums/layer";
import { NeonLayer } from "@pod/layers";
import {
  IArtwork,
  IArtworkLayer,
  IArtworkLayerProperty,
  IArtworkLayerTools,
} from "@pod/types/artwork";
import { BoundingRect } from "@pod/types/common";
import { calculateCosSinValues } from "@pod/utils/geometry";
import { autoFitFontSize, loadFont } from "@pod/utils/text";

/**
 * 数据格式化
 */
export default async function normalizeArtwork(artwork: IArtwork) {
  // 模板排序
  artwork.templates.sort((a, b) => {
    return Number(a.sort) - Number(b.sort);
  });

  // string转number
  if (typeof artwork.plan_config?.type === "string") {
    artwork.plan_config.type = Number(artwork?.plan_config.type);
  }
  if (typeof artwork.width === "string") {
    artwork.width = Number(artwork.width);
    artwork.high = Number(artwork.high);
  }

  // 某些情况下templates里面是老数据格式
  if (artwork.simple_templates) {
    artwork.templates = artwork.simple_templates;
  }

  // 有图片资源池的情况，恢复图片原始地址
  if (artwork.img_pool) {
    artwork.clipart_categories.forEach((category) => {
      category.list?.forEach((item) => {
        if (typeof item.image_url === "number") {
          item.image_url = artwork.img_pool![item.image_url as number];
        }
        if (typeof item.thumb_image_url === "number") {
          item.thumb_image_url = artwork.img_pool![item.thumb_image_url as number];
        }
      });
    });
  }

  // 图层数据转换
  const jobs = artwork.templates.flatMap((template) =>
    reorderLayers(template.layers).map((layer) => normalizeLayer(layer, artwork)),
  );
  // Complete legacy normalization before consumers create immutable editor
  // snapshots or expose the document to renderers.
  await Promise.all(jobs);
}

/**
 * 图层排序
 */
export function reorderLayers(layers: IArtworkLayer[]) {
  function handleReorder(layers: IArtworkLayer[], parentId = 0) {
    let flatLayers: IArtworkLayer[] = [];

    // 过滤所有父图层
    layers
      .filter((layer) => layer.pid === parentId)
      // 按 index_layer 排序
      .sort((a, b) => b.index_layer - a.index_layer)
      .forEach((layer) => {
        // 添加父图层
        flatLayers.push(layer);
        // 递归处理子图层
        const childLayers = handleReorder(layers, layer.layer_id);
        flatLayers = flatLayers.concat(childLayers);
      });

    return flatLayers;
  }

  // 重新排序
  const sortedLayers = handleReorder(layers);
  // 更新 index_layer
  sortedLayers.forEach((item, index, arr) => {
    item.index_layer = arr.length - index;
  });
  // 更新原始 layers 中的值，但不改变引用地址
  layers.splice(0, layers.length, ...sortedLayers);

  return layers;
}

/**
 * 图层数据转换
 */
function normalizeLayer(layer: IArtworkLayer, artwork: IArtwork) {
  // property可能为空或是数组
  if (!layer.property || Array.isArray(layer.property)) {
    layer.property = {};
  }
  const { tools, property } = layer;

  // 处理旧数据
  handleOldValues(layer);

  // 字符串类型转数字类型，原本就应该是number类型，有不少脏数据要处理
  convertStringValue(layer);

  // 某些字段为空时会返回数组类型，导致无法修改属性
  removeArrayValue(layer);

  // 有些默认值为0，其实是脏数据
  removeDefaultValue(property);

  // 去掉scale的概念，直接用宽高就够了
  removeScale(tools);

  // 统一原点类型以及校正位置，兼容老数据
  normalizePosition(layer);

  // 恢复图片地址
  if (artwork.img_pool) {
    if (layer.type === "image" && typeof layer.url === "number") {
      layer.url = artwork.img_pool![layer.url as number];
    }
  }
  return fitLegacyParagraph(layer);
}

function handleOldValues(layer: IArtworkLayer) {
  const { tools, property } = layer;

  // 旧数据中，text可能是一个对象
  if (layer.type === "paragraph" && typeof tools.text === "object") {
    tools.text = property.base_paragraph?.text;
  }

  // 旧数据中，开启了文本自动缩放的文本最大宽度可能只在tools里有
  if (
    layer.type === "text" &&
    property.base_text?.scaleOn &&
    !property.base_text.fixedWidth &&
    tools.fixedWidth
  ) {
    property.base_text.fixedWidth = tools.fixedWidth * (tools.scaleX ?? 1);
  }

  // 旧数据中，可能没有角度
  if (tools.angle === undefined) {
    tools.angle = 0;
  }

  // 如果启用图层共享并且有前置条件，去掉前置条件
  if (property.condition?.layer) {
    if (
      (layer.type === "image" &&
        property.individuation_image?.option === ImageLayerOption.SHARE_LAYER) ||
      (layer.type === "text" && property.base_text?.option === 2)
    ) {
      property.condition = {};
    }
  }

  // 转为新图片上传数据格式
  const imageUpload = property.imageUpload;
  if (imageUpload && !imageUpload?.type) {
    imageUpload.type = imageUpload.useCutOut ? 2 : 1;
  }

  // 填充霓虹灯效果数据源
  if (layer.type === "neon") {
    const neon = property.neon!;
    const { colors } = neon;

    if (!colors?.length) {
      neon!.colors = Array.from(NeonLayer.Colors);
    }
  }
}

async function fitLegacyParagraph(layer: IArtworkLayer) {
  const { tools, property } = layer;
  if (layer.type !== "paragraph" || tools.__fontSize) return;
  let text = property.base_paragraph?.text || "";
  const it = property.individuation_paragraph;
  if (it?.presuffixAuto) text = (it.frontText || "") + text + (it.suffixText || "");

  // A legacy missing/slow font must never block loading the artwork forever.
  // Font loading may finish later, but no late document mutation is retained.
  if (tools.fontUrl) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        loadFont(tools.fontFamily!, tools.fontUrl),
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, 2500);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
  tools.__fontSize = autoFitFontSize(text, {
    maxFontSize: tools.fontSize!,
    fontFamily: tools.fontFamily,
    lineHeight: tools.lineHeight,
    containerWidth: tools.width,
    containerHeight: tools.height,
    strokeWidth: tools.strokeEnable ? tools.strokeWidth : undefined,
  });
}

function normalizePosition(layer: IArtworkLayer) {
  const { tools } = layer;

  switch (layer.type) {
    case "image":
    case "paragraph":
      if (tools.originX === "center" && tools.originY === "center") {
        tools.originX = "left";
        tools.originY = "top";

        // 计算左上角相对于中心点的偏移量
        const offsetX = -tools.width / 2;
        const offsetY = -tools.height / 2;

        // 有角度的情况，单独计算偏移
        if (tools.angle) {
          const { cosTheta, sinTheta } = calculateCosSinValues(tools.angle);
          const rotatedOffsetX = offsetX * cosTheta - offsetY * sinTheta;
          const rotatedOffsetY = offsetX * sinTheta + offsetY * cosTheta;
          tools.left += rotatedOffsetX;
          tools.top += rotatedOffsetY;
        } else {
          // 没有角度时，直接减去宽高的一半
          tools.left += offsetX;
          tools.top += offsetY;
        }
      }
      break;
    case "text":
      if (tools.originX === "left") {
        if (tools.angle) {
          const { cosTheta, sinTheta } = calculateCosSinValues(tools.angle);
          const centerX = tools.left - tools.width / 2;
          const centerY = tools.top - tools.height / 2;
          const relativeLeft = tools.left - centerX;
          const relativeTop = tools.top - centerY;
          const rotatedLeft = relativeLeft * cosTheta - relativeTop * sinTheta;
          const rotatedTop = relativeLeft * sinTheta + relativeTop * cosTheta;
          tools.left = rotatedLeft + centerX;
          tools.top = rotatedTop + centerY;
        } else {
          tools.left += tools.width / 2;
        }
      } else if (tools.originX === "right") {
        if (tools.angle) {
          const { cosTheta, sinTheta } = calculateCosSinValues(tools.angle);
          const centerX = tools.left + tools.width / 2;
          const centerY = tools.top + tools.height / 2;
          const relativeLeft = tools.left - centerX;
          const relativeTop = tools.top - centerY;
          const rotatedLeft = relativeLeft * cosTheta - relativeTop * sinTheta;
          const rotatedTop = relativeLeft * sinTheta + relativeTop * cosTheta;
          tools.left = rotatedLeft + centerX;
          tools.top = rotatedTop + centerY;
        } else {
          tools.left -= tools.width / 2;
        }
      }

      if (tools.originX !== "center") {
        tools.originX = "center";
      }
      break;
  }
}

function convertStringValue(layer: IArtworkLayer) {
  const { tools, property } = layer;

  if (typeof tools.fontType === "string") {
    tools.fontType = Number(tools.fontType) as FontType;
  }
  if (typeof property.anotherLayer?.layer === "string") {
    property.anotherLayer.layer = Number(property.anotherLayer.layer);
  }
  if (typeof property.condition?.layer?.value === "string") {
    property.condition.layer.value = Number(property.condition.layer.value);
  }

  switch (layer.type) {
    case "text":
      const it = property.individuation_text;
      if (typeof it?.fontSelectCategory?.value === "string") {
        it.fontSelectCategory!.value = Number(it.fontSelectCategory.value);
      }
      if (typeof it?.colorSelectCategory?.value === "string") {
        it.colorSelectCategory!.value = Number(it.colorSelectCategory.value);
      }
      if (typeof it?.multicolorSelectCategory?.value === "string") {
        it.multicolorSelectCategory!.value = Number(it?.multicolorSelectCategory?.value);
      }
      break;
    case "paragraph":
      const ip = property.individuation_paragraph;
      if (typeof ip?.fontSelectCategory?.value === "string") {
        ip.fontSelectCategory!.value = Number(ip.fontSelectCategory.value);
      }
      if (typeof ip?.colorSelectCategory?.value === "string") {
        ip.colorSelectCategory!.value = Number(ip.colorSelectCategory.value);
      }
      break;
    case LayerType.OPTION:
      const bo = property.base_option;
      if (typeof bo?.category?.value === "string") {
        bo.category!.value = Number(bo.category.value);
      }
  }
}

function removeArrayValue(layer: IArtworkLayer) {
  const { property } = layer;

  switch (layer.type) {
    case "text":
      const it = property.individuation_text;

      if (Array.isArray(it?.colorSelectCategory)) {
        it.colorSelectCategory = undefined;
      }
      if (Array.isArray(it?.multicolorSelectCategory)) {
        it.multicolorSelectCategory = undefined;
      }
      if (Array.isArray(it?.fontSelectCategory)) {
        it.fontSelectCategory = undefined;
      }
      break;
    case "paragraph":
      const ip = property.individuation_paragraph;

      if (Array.isArray(ip?.colorSelectCategory)) {
        ip.colorSelectCategory = undefined;
      }
      if (Array.isArray(ip?.fontSelectCategory)) {
        ip.fontSelectCategory = undefined;
      }
      break;
    case "image":
      if (Array.isArray(property.clipart)) {
        property.clipart = undefined;
      }
      if (Array.isArray(property.clipartGroup)) {
        property.clipartGroup = undefined;
      }
      if (Array.isArray(property.condition)) {
        property.condition = undefined;
      }
      if (Array.isArray(property.imageUpload)) {
        property.imageUpload = undefined;
      }
      if (Array.isArray(property.clipart?.category)) {
        property.clipart!.category = undefined;
      }
      if (Array.isArray(property.clipartGroup?.group)) {
        property.clipartGroup!.group = undefined;
      }
      if (Array.isArray(property.map)) {
        property.map = undefined;
      }
      if (Array.isArray(property.imageText)) {
        property.imageText = undefined;
      }
      break;
    case "color":
      if (Array.isArray(property.base_color?.colorSelectCategory)) {
        property.base_color.colorSelectCategory = undefined;
      }
      break;
    case "option":
      if (Array.isArray(property.base_option?.category)) {
        property.base_option.category = undefined;
      }
  }
  if (Array.isArray(property.anotherLayer)) {
    property.anotherLayer = undefined;
  }
  if (Array.isArray(property.condition)) {
    property.condition = undefined;
  }
}

/**
 * 处理默认值为0的情况
 * 为0都改为null
 */
function removeDefaultValue(property: Partial<IArtworkLayerProperty>) {
  // 处理图片
  if (property.clipart?.category?.valueCategoryId === 0) {
    property.clipart.category.valueCategoryId = null;
  }
  if (property.clipart?.category?.valueDefault === 0) {
    property.clipart.category.valueDefault = null;
  }
  if (property.clipartGroup?.group?.valueCategoryId === 0) {
    property.clipartGroup.group.valueCategoryId = null;
  }
  if (property.clipartGroup?.group?.valueDefaultGroup === 0) {
    property.clipartGroup.group.valueDefaultGroup = null;
  }
  if (property.clipartGroup?.group?.valueDefault === 0) {
    property.clipartGroup.group.valueDefault = null;
  }

  // 处理文本
  if (property.individuation_text?.colorSelectCategory?.selectID === 0) {
    property.individuation_text.colorSelectCategory.selectID = null;
  }
  if (property.individuation_text?.colorSelectCategory?.value === 0) {
    property.individuation_text.colorSelectCategory.value = null;
  }
  if (property.individuation_text?.fontSelectCategory?.selectID === 0) {
    property.individuation_text.fontSelectCategory.selectID = null;
  }
  if (property.individuation_text?.fontSelectCategory?.value === 0) {
    property.individuation_text.fontSelectCategory.value = null;
  }

  // 处理段落
  if (property.individuation_paragraph?.colorSelectCategory?.selectID === 0) {
    property.individuation_paragraph.colorSelectCategory.selectID = null;
  }
  if (property.individuation_paragraph?.colorSelectCategory?.value === 0) {
    property.individuation_paragraph.colorSelectCategory.value = null;
  }
  if (property.individuation_paragraph?.fontSelectCategory?.selectID === 0) {
    property.individuation_paragraph.fontSelectCategory.selectID = null;
  }
  if (property.individuation_paragraph?.fontSelectCategory?.value === 0) {
    property.individuation_paragraph.fontSelectCategory.value = null;
  }

  // 处理附加选项
  if (property.base_option?.category?.valueDefault === 0) {
    property.base_option.category.valueDefault = null;
  }

  // 处理条件设置
  if (property.condition?.layer?.value === 0) {
    property.condition.layer.value = null;
  }
  if (
    property.condition?.layer?.valueTargetIds?.some((id) => id == null) ||
    property.condition?.layer?.valueTargetIds?.includes(0)
  ) {
    property.condition.layer.valueTargetIds = [];
  }

  // 处理图层共享
  if (property.anotherLayer?.layer === 0) {
    property.anotherLayer.layer = null;
  }
}

/**
 * 去掉scale的概念
 * 简化后续的数据处理
 */
function removeScale(tools: IArtworkLayerTools) {
  // 去掉宽、高、字体大小的scale概念
  if (tools.scaleX && tools.scaleX !== 1) {
    tools.width *= tools.scaleX;
    if (tools.fontSize) {
      tools.fontSize *= tools.scaleX;
    }
  }
  if (tools.scaleY && tools.scaleY !== 1) {
    tools.height *= tools.scaleY;
  }
  // 有缩放比例且有角度的要重新计算位置
  if (tools.scaleX && tools.scaleY && tools.angle && (tools.scaleX !== 1 || tools.scaleY !== 1)) {
    const { cosTheta, sinTheta } = calculateCosSinValues(tools.angle);
    const centerX = tools.left - tools.width / 2;
    const centerY = tools.top - tools.height / 2;
    const relativeLeft = tools.left - centerX;
    const relativeTop = tools.top - centerY;
    const rotatedLeft = relativeLeft * cosTheta - relativeTop * sinTheta;
    const rotatedTop = relativeLeft * sinTheta + relativeTop * cosTheta;
    tools.left = rotatedLeft + centerX;
    tools.top = rotatedTop + centerY;
  }

  function resetReposition(r: BoundingRect) {
    // 只有scaleX或scaleY不等于1才处理
    const scaleX = (r.scaleX ?? 1) * (tools.scaleX ?? 1);
    const scaleY = (r.scaleY ?? 1) * (tools.scaleY ?? 1);
    if (scaleX !== 1 || scaleY !== 1) {
      r.width *= scaleX;
      r.height *= scaleY;
      r.scaleX = 1;
      r.scaleY = 1;
    }
  }

  // 剪贴画组的情况
  const gr = tools.grouped_reposition;
  if (gr) {
    for (const key in gr) {
      resetReposition(gr[key]);
    }
  }
  // 剪贴画的情况
  const r = tools.clipart_reposition;
  if (r) {
    resetReposition(r);
  }

  if (tools.scaleX !== 1) {
    tools.scaleX = 1;
  }
  if (tools.scaleY !== 1) {
    tools.scaleY = 1;
  }
}
