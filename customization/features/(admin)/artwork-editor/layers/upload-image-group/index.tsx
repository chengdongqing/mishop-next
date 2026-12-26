// 本文件实现一个可复用的“图片/颜色项组”组件（ImageGroup）
// 作用：在上传样式、资源选择等 UI 场景中显示一组可选项（颜色块或缩略图），支持单选或多选。
// 数据来源：options（IResource 或类似结构）由上层传入；value 表示当前已选项（单值或数组）；onChange 将选中结果回传给上层。
// 主要职责：
//  - 渲染每个 options 项，支持展示 color、thumb_image_url 或名称占位；
//  - 在 selectable 模式下显示选中样式与勾选图标；
//  - 支持单选（value 为单个 id）与多选（value 为 id 数组），点击时切换选中状态并通过 onChange 通知父组件；
//  - 提供大小（size）与间距（spacing）配置以便在不同布局下复用。
import { CheckIcon } from "@/components/icons/customization/common";
import { Row, Tooltip } from "antd";
import classNames from "classnames";
import { memo } from "react";
import styles from "./styles.module.css";

export interface BaseImageProps<T> {
  id: T;
  name?: string;
  thumb_image_url?: string;
  color?: string;
  thumb_image_name?: string;
}

type ImageId = string | number;

interface ImageGroupProps<T extends BaseImageProps<ImageId>, V extends ImageId | ImageId[]> {
  selectable?: boolean;
  options?: T[];
  value?: V | null;
  size?: number | string;
  spacing?: number | string;

  onChange?(value: V, item: T): void;
}

const ImageGroupWithoutMemo = function <
  T extends BaseImageProps<ImageId>,
  V extends ImageId | ImageId[],
>({ selectable, options, value, size, spacing, onChange }: ImageGroupProps<T, V>) {
  // 点击处理：根据 value 类型（单值或数组）决定单选或多选行为
  function handleClick(id: T["id"], item: T) {
    if (!Array.isArray(value)) {
      // 单选模式：如果点击的是当前已选项，则不进行任何操作（不取消）
      if (id === value) {
        return;
      }
      onChange?.(id as V, item);
    } else {
      // 多选模式：保持原有的切换逻辑（包含/移除）
      const newValue = value.includes(id) ? value.filter((item) => item !== id) : [...value, id];
      onChange?.(newValue as V, item);
    }
  }

  // 判断某项是否被选中（考虑单值或数组两种情况）
  function isActive(id: T["id"]) {
    return !Array.isArray(value) ? id === value : value.includes(id);
  }

  return (
    <Row className={classNames(styles.image_group, selectable && styles.selectable)}>
      {options?.map((item) => (
        <div key={item.id}>
          <Tooltip key={item.id} title={item.name}>
            <div
              className={classNames(styles.group_item, isActive(item.id) && styles.active)}
              style={{
                width: size,
                height: size,
                marginRight: spacing,
                marginBottom: spacing,
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  e.stopPropagation();
                  e.currentTarget.click();
                }
              }}
              onClick={() => {
                // 点击触发选择切换
                handleClick(item.id, item);
              }}
            >
              {/* 渲染内容规则：
                  - 优先显示 color（支持单色或 gradient/comma 列表）
                  - 然后显示缩略图 thumb_image_url
                  - 否则显示 name 文本作为占位
              */}
              {item.color ? (
                !item.color.includes(",") || item.color.includes("gradient") ? (
                  <div className={styles.color} style={{ background: item.color }} />
                ) : (
                  <div className={classNames(styles.color, "flex")}>
                    {item.color.split(",").map((color, i) => (
                      <span key={i} className={"flex-1"} style={{ backgroundColor: color }} />
                    ))}
                  </div>
                )
              ) : item.thumb_image_url ? (
                <img className={styles.image_thumb} src={item.thumb_image_url} alt={item.name} />
              ) : (
                <div
                  className={
                    "flex h-full w-full items-center justify-center bg-white text-nowrap text-black"
                  }
                >
                  {item.name}
                </div>
              )}
              {/* 勾选标识：仅在 selectable 模式展示 */}
              {selectable && (
                <div className={styles.checkmark}>
                  <CheckIcon className={styles.icon} />
                </div>
              )}
            </div>
          </Tooltip>
          {/* 缩略图下方可显示附加名称（thumb_image_name），便于区分文件名或来源 */}
          <div style={{ textAlign: "center", marginBottom: "6px", fontSize: "12px" }}>
            {item.thumb_image_name}
          </div>
        </div>
      ))}
    </Row>
  );
};

const ImageGroup = memo(ImageGroupWithoutMemo) as typeof ImageGroupWithoutMemo;

export default ImageGroup;
