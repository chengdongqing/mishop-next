import { ResourceCategory } from "@pod/enums/resource";
import { IArtworkLayer, MultipleControlType } from "@pod/types/artwork";
import { IFormGroup, IFormItemType } from "@pod/types/preview";
import { IResource, IResourceCategory } from "@pod/types/resource";
import { sleep } from "@pod/utils/common";

/**
 * 获取选择器类型
 */
export function getShowType(showType: number, showThumbnail = false): IFormItemType {
  switch (showType) {
    case 1:
      return "imageSelect";
    case 2:
      return showThumbnail ? "imageSelect" : "select";
    default:
      return "radio";
  }
}

/**
 * 异步加载资源
 */
export async function loadResourceCategory(
  resourceCategories: IResourceCategory[],
  categoryId: number,
  categoryType: ResourceCategory,
  timeout = 2500,
) {
  const load = () => {
    return resourceCategories.find((item) => {
      return item.id === categoryId && item.category_type === categoryType;
    });
  };

  let result: IResourceCategory | undefined = undefined;
  const startTime = Date.now();

  while (!result?.list && Date.now() - startTime < timeout) {
    result = load();
    if (!result?.list) {
      await sleep(200);
    }
  }

  return (
    result || {
      list: [],
      type: undefined,
      json: undefined,
    }
  );
}

/**
 * 处理多重控制
 */
export function handleMultipleControl({
  layer,
  options,
  res,
  text,
  layers,
  groups,
  type,
}: {
  layer: IArtworkLayer;
  options?: IResource[];
  res?: IResource;
  text?: string;
  layers: IArtworkLayer[];
  groups: IFormGroup[];
  type?: MultipleControlType;
}) {
  // 判断是否有多重控制
  if (!layer.multiple_control?.length) {
    return;
  }

  const groupLayers = layers.filter((item) => {
    return (
      item.id !== layer.id &&
      item.multiple_control?.some((control) => {
        return layer.multiple_control?.some((control1) => {
          return control.group_id === control1.group_id;
        });
      })
    );
  });

  // 当前选项的索引
  const selectedIndex =
    options && res
      ? options.findIndex((item) => {
          return item.id === res.id;
        })
      : 0;

  groupLayers.forEach((layer1) => {
    layer1.multiple_control?.forEach((control) => {
      if (
        !layer?.multiple_control?.some((control1) => {
          return control1.group_id === control.group_id && control1.type === control.type;
        })
      ) {
        return;
      }

      // 更新图片
      if (control.type === "image") {
        const targetFormItem = groups.find((item) => item.layerId === layer1.id)?.children[0];
        targetFormItem?.updateByIndex?.(selectedIndex);
      }
      // 更新文本
      else if (text !== undefined && control.type === "text" && (!type || control.type === type)) {
        const targetFormItem = groups
          .find((item) => item.layerId === layer1.id)
          ?.children.find((item) => item.key.endsWith("input"));
        targetFormItem?.updateLayer(text, true);
      }
      // 更新颜色
      else if (control.type === "color" && (!type || control.type === type)) {
        const targetFormItem = groups.find((item) => {
          return item.layerId === layer1.id && item.children.some((c) => c.key.endsWith("color"));
        })?.children[0];
        targetFormItem?.updateByIndex?.(selectedIndex);
      }
      // 更新字体
      else if (control.type === "font" && (!type || control.type === type)) {
        const targetFormItem = groups.find((item) => {
          return item.layerId === layer1.id && item.children.some((c) => c.key.endsWith("font"));
        })?.children[0];
        targetFormItem?.updateByIndex?.(selectedIndex);
      }
    });
  });
}
