import { CheckIcon } from "@/components/icons/customization/common";
import { useFormContext } from "@pod/contexts/front/FormContext";
import { loadImage } from "@pod/utils/file";
import { loadFont } from "@pod/utils/text";
import { ISelectOption } from "@pod/types/common";
import {
  findResourceOption,
  resourceThumbnail,
  isResourceCategoryOption,
} from "@pod/utils/resource-selection";
import { Loading3QuartersOutlined } from "@ant-design/icons";
import { useRequest } from "ahooks";
import { App, Row, Select, Tooltip } from "antd";
import classNames from "classnames";
import { memo, useMemo, useEffect, useState } from "react";
import styles from "./ImageSelect.module.css";
import choiceStyles from "@pod/styles/personalization-choice.module.css";

export type BasicImageSelectOption = ISelectOption & {
  type?: string;
  image_url?: string;
  thumb_image_url?: string;
  color?: string;
  category_type?: unknown;
  children_type?: unknown;
  relation_id?: unknown;
};

function fontThumbnail(item: BasicImageSelectOption) {
  return item.thumb_image_url && item.thumb_image_url !== item.image_url
    ? item.thumb_image_url
    : undefined;
}
function FontOptionSample({ item }: { item: BasicImageSelectOption }) {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    setLoaded(false);
    if (item.image_url)
      void loadFont(item.name, item.image_url, true)
        .then(() => {
          if (active) setLoaded(true);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [item.name, item.image_url]);
  // Font files are not images; display the chosen face itself if there is
  // no independently stored thumbnail.
  return (
    <span
      title={item.name}
      aria-hidden="true"
      style={{
        fontFamily: loaded ? item.name : undefined,
        fontSize: "18px",
        lineHeight: 1.1,
      }}
    >
      {item.name}
    </span>
  );
}

interface ImageSelectProps<T extends BasicImageSelectOption> {
  options: T[];
  value?: number | null;
  showTooltip?: boolean;
  tooltipType?: string;
  showThumbnails?: string;
  dropdownMode?: boolean;
  placeholder?: string;
  allowUnselect?: boolean;

  onChange?(option: T | undefined): void;
}

export const ImageSelect = memo(function ImageSelect<T extends BasicImageSelectOption>({
  dropdownMode = false,
  ...props
}: ImageSelectProps<T>) {
  if (!props.options?.length) {
    return null;
  }

  const value = findResourceOption(props.options, props.value)?.id;
  return dropdownMode ? (
    <ImageSelectDropdownMode {...props} value={value} />
  ) : (
    <ImageSelectGridMode {...props} value={value} />
  );
});

function ImageSelectGridMode<T extends BasicImageSelectOption>({
  options,
  value,
  showTooltip = true,
  tooltipType,
  allowUnselect,
  placeholder,
  onChange,
}: ImageSelectProps<T>) {
  return (
    <div className={styles.image_select} role="group" aria-label={placeholder || "选择资源"}>
      {options.map((item) => (
        <ImageSelectGridItem
          key={item.id}
          item={item}
          isActive={item.id === value}
          showTooltip={showTooltip}
          tooltipType={tooltipType}
          onClick={() => {
            if (allowUnselect === false) {
              onChange?.(item);
            } else {
              onChange?.(item.id === value ? undefined : item);
            }
          }}
        />
      ))}
    </div>
  );
}

function ImageSelectGridItem<T extends BasicImageSelectOption>({
  item,
  isActive,
  onClick,
  showTooltip,
  tooltipType,
}: {
  item: T;
  isActive: boolean;
  showTooltip?: boolean | null;
  tooltipType?: string;
  onClick(): void;
}) {
  const { direction } = useFormContext();
  const { notification } = App.useApp();
  const isFont = item.type === "font";
  const thumbnail = resourceThumbnail(item);
  const textOnlyCategory = isResourceCategoryOption(item) && !thumbnail;
  const { loading, run } = useRequest(
    (url: string) => (isFont ? loadFont(item.name, url, true) : loadImage(url)),
    {
      manual: true,
      loadingDelay: 200,
      onSuccess: onClick,
      onError() {
        notification.error({
          message: isFont ? "字体加载失败" : "资源加载失败",
          description: item.name,
        });
      },
    },
  );

  return (
    <Tooltip
      trigger={["hover", "focus"]}
      open={showTooltip === false ? false : undefined} //兼容老数据，老数据没有showTooltip字段，所以只有false时，才会不显示tooltip
      title={
        tooltipType === "2" && isFont ? (
          fontThumbnail(item) ? (
            <img src={fontThumbnail(item)} alt={item.name} />
          ) : (
            <FontOptionSample item={item} />
          )
        ) : tooltipType === "2" && item.image_url ? (
          <div className={styles.tooltip}>
            <img src={item.image_url} alt={item.name} draggable={false} width={"100%"} />
            <div className={"text-ellipsis"} style={{ width: "100%" }}>
              {item.name}
            </div>
          </div>
        ) : (
          item.name
        )
      }
    >
      <button
        type="button"
        aria-label={item.name}
        aria-pressed={isActive}
        disabled={loading}
        className={classNames(
          styles.image_item,
          choiceStyles.choice,
          isActive && choiceStyles.selected,
          textOnlyCategory && styles.category_name_item,
          "text-ellipsis",
        )}
        dir={direction}
        onClick={() => {
          if (item.image_url) {
            run(item.image_url);
          } else {
            onClick();
          }
        }}
      >
        {/* 缩略图 */}
        {isFont ? (
          fontThumbnail(item) ? (
            <img src={fontThumbnail(item)} alt="" draggable={false} />
          ) : (
            <FontOptionSample item={item} />
          )
        ) : item.color ? (
          !item.color.includes(",") || item.color.includes("gradient") ? (
            <span aria-hidden="true" className={styles.color} style={{ background: item.color }} />
          ) : (
            <MulticolorThumbnail value={item.color} />
          )
        ) : thumbnail ? (
          <img src={thumbnail} alt="" draggable={false} />
        ) : (
          <span>{item.name}</span>
        )}

        {/* 选中的标记 */}
        {isActive && (
          <span aria-hidden="true" className={choiceStyles.checkmark}>
            <CheckIcon />
          </span>
        )}

        {/* 加载中动画 */}
        {loading && (
          <span aria-hidden="true" className={styles.loading_icon}>
            <Loading3QuartersOutlined spin />
          </span>
        )}
      </button>
    </Tooltip>
  );
}

function ImageSelectDropdownMode<T extends BasicImageSelectOption>({
  options,
  value,
  showThumbnails,
  onChange,
  placeholder,
}: ImageSelectProps<T>) {
  const { direction } = useFormContext();

  return (
    <Select
      aria-label={placeholder || "选择资源"}
      value={value}
      onChange={(_, item) => {
        onChange?.(item as T);
      }}
      placeholder={placeholder}
      options={options}
      fieldNames={{ label: "name", value: "id" }}
      virtual={false}
      optionRender={(option) => {
        const item = option.data as T;
        const thumbnail = resourceThumbnail(item);
        const hasThumbnail =
          showThumbnails !== "0" && !!(thumbnail || item.type === "font" || item.color);
        const name = (
          <div
            className={
              hasThumbnail ? styles.select_option_name : styles.select_option_name_no_image
            }
            style={{ direction: direction === "rtl" ? "rtl" : undefined }}
          >
            {direction === "rtl" && item.name.includes("#")
              ? item.name.replace("#", "") + " #"
              : item.name}
          </div>
        );
        return (
          <Row
            align={"middle"}
            style={{
              flexDirection: direction === "rtl" ? "row-reverse" : "row",
            }}
          >
            {direction === "rtl" && name}
            {hasThumbnail && (
              <div
                className={styles.image_item}
                style={{
                  marginTop: "5px",
                  marginBottom: "5px",
                  marginLeft: direction === "rtl" ? "10px" : undefined,
                }}
              >
                {item.type === "font" ? (
                  fontThumbnail(item) ? (
                    <img
                      src={fontThumbnail(item)}
                      className={styles.select_thumbnail}
                      alt={item.name}
                    />
                  ) : (
                    <FontOptionSample item={item} />
                  )
                ) : item.color ? (
                  !item.color.includes(",") ? (
                    <div className={styles.color} style={{ backgroundColor: item.color }} />
                  ) : (
                    <MulticolorThumbnail value={item.color} />
                  )
                ) : thumbnail ? (
                  <img src={thumbnail} className={styles.select_thumbnail} alt={item.name} />
                ) : null}
              </div>
            )}
            {direction !== "rtl" && name}
          </Row>
        );
      }}
    />
  );
}

function MulticolorThumbnail({ value }: { value: string }) {
  const colors = useMemo(() => value.split(","), [value]);

  return (
    <span className={"flex h-full w-full"}>
      {colors.map((color, i) => (
        <span key={i} className={"flex-1"} style={{ backgroundColor: color }} />
      ))}
    </span>
  );
}
