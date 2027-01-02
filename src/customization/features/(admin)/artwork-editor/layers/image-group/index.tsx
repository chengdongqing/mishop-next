import { CheckIcon } from "@/components/icons/customization/common";
import { Row, Tooltip } from "antd";
import clsx from "clsx";
import { memo, type ReactNode } from "react";

export interface BaseImageProps<T> {
  id: T;
  name?: string;
  thumb_image_url?: string;
  color?: string;
}

type ImageId = string | number;
export interface ImageGroupProps<T extends BaseImageProps<ImageId>, V extends ImageId | ImageId[]> {
  selectable?: boolean;
  options?: T[];
  value?: V | null;
  size?: number | string;
  spacing?: number | string;
  /** Upload styles preserve their caption and ignore clicking the current single selection. */
  getCaption?: (item: T) => ReactNode;
  renderPreview?: (item: T) => ReactNode;
  ignoreSameSingleSelection?: boolean;
  onChange?(value: V, item: T): void;
}

const ImageGroupWithoutMemo = function <
  T extends BaseImageProps<ImageId>,
  V extends ImageId | ImageId[],
>({
  selectable,
  options,
  value,
  size,
  spacing,
  onChange,
  getCaption,
  renderPreview,
  ignoreSameSingleSelection,
}: ImageGroupProps<T, V>) {
  function handleClick(id: T["id"], item: T) {
    if (!Array.isArray(value)) {
      if (ignoreSameSingleSelection && id === value) return;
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
    <Row>
      {options?.map((item) => {
        const active = isActive(item.id);
        const choice = (
          <Tooltip key={item.id} title={item.name}>
            <div
              className={clsx(
                "relative rounded-[3px] overflow-hidden",
                selectable
                  ? "w-[46px] h-[46px] me-0 mb-0 border-[3px] border-solid cursor-pointer"
                  : "w-[40px] h-[40px] me-[4px] mb-[4px]",
                selectable && (active ? "border-[var(--color-primary)]" : "border-transparent"),
              )}
              style={{ width: size, height: size, marginRight: spacing, marginBottom: spacing }}
              role="button"
              tabIndex={0}
              aria-pressed={selectable ? active : undefined}
              onKeyDown={(e) => {
                if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  e.stopPropagation();
                  e.currentTarget.click();
                }
              }}
              onClick={() => handleClick(item.id, item)}
            >
              {renderPreview ? (
                renderPreview(item)
              ) : item.color ? (
                !item.color.includes(",") || item.color.includes("gradient") ? (
                  <div className="w-full h-full" style={{ background: item.color }} />
                ) : (
                  <div className="w-full h-full flex">
                    {item.color.split(",").map((color, i) => (
                      <span key={i} className="flex-1" style={{ backgroundColor: color }} />
                    ))}
                  </div>
                )
              ) : item.thumb_image_url ? (
                <img
                  className="w-full h-full object-cover bg-[#d6d6d6]"
                  src={item.thumb_image_url}
                  alt={item.name}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-white text-nowrap text-black">
                  {item.name}
                </div>
              )}
              {selectable && (
                <div
                  className={clsx(
                    "absolute! top-0 left-0 w-[17px] h-[17px] bg-[var(--color-primary)] flex items-center justify-center",
                    active ? "visible" : "invisible",
                  )}
                >
                  <CheckIcon className="text-white -ms-[3px] -mt-[3px]" />
                </div>
              )}
            </div>
          </Tooltip>
        );
        return getCaption ? (
          <div key={item.id}>
            {choice}
            <div className="text-center mb-[6px] text-[12px]">{getCaption(item)}</div>
          </div>
        ) : (
          choice
        );
      })}
    </Row>
  );
};
const ImageGroup = memo(ImageGroupWithoutMemo) as typeof ImageGroupWithoutMemo;
export default ImageGroup;
