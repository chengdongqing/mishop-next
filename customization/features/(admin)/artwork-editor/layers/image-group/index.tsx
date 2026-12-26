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
  function handleClick(id: T["id"], item: T) {
    if (!Array.isArray(value)) {
      onChange?.(id as V, item);
    } else {
      const newValue = value.includes(id) ? value.filter((item) => item !== id) : [...value, id];
      onChange?.(newValue as V, item);
    }
  }

  function isActive(id: T["id"]) {
    return !Array.isArray(value) ? id === value : value.includes(id);
  }

  return (
    <Row className={classNames(styles.image_group, selectable && styles.selectable)}>
      {options?.map((item) => (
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
              handleClick(item.id, item);
            }}
          >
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
            {selectable && (
              <div className={styles.checkmark}>
                <CheckIcon className={styles.icon} />
              </div>
            )}
          </div>
        </Tooltip>
      ))}
    </Row>
  );
};

const ImageGroup = memo(ImageGroupWithoutMemo) as typeof ImageGroupWithoutMemo;

export default ImageGroup;
