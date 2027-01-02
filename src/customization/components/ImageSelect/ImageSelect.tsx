import { Swatch } from "@pod/components/MaterialSwatch";
import { defaultLight, type Material } from "@pod/utils/artwork/material";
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
import clsx from "clsx";
import { memo, useContext, useMemo, useEffect, useState } from "react";
import { InlineNativePurchaseContext } from "@pod/features/native-product-preview/InlineNativePurchaseContext";
import { AdminCampaignPreviewContext } from "@pod/features/native-product-preview/AdminCampaignPreviewContext";
import buyerStyles from "@pod/features/(front)/styles.module.css";
const choiceTile =
  "mb-2.5 me-2.5 flex cursor-pointer items-center justify-center rounded-[3px] border border-transparent shadow-[0_0_3px_rgba(0,0,0,0.2)] [&_img]:size-full [&_img]:object-contain";
// This is an artwork preview backing, not a themed UI panel. The
// admin dark-mode rule rewrites bg-white, making transparent dark artwork unreadable.
const imageTile = choiceTile + " size-[60px] overflow-hidden bg-[#fff] p-[3px] text-[#262626]";
const namedTile =
  choiceTile +
  " h-auto min-h-9 w-auto min-w-[60px] max-w-full overflow-visible whitespace-normal bg-[var(--color-bg,#fff)] py-1.5 ps-2 pe-[22px] text-[var(--color-text-primary,#333)] [word-break:break-word]";
import choiceStyles from "@pod/styles/personalization-choice.module.css";

export type BasicImageSelectOption = ISelectOption & {
  type?: string;
  material?: Material;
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
    <div className="flex flex-wrap" role="group" aria-label={placeholder || "选择资源"}>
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
          title: isFont ? "字体加载失败" : "资源加载失败",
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
          <div className="flex w-[200px] flex-col items-center justify-center text-center">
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
        className={clsx(
          textOnlyCategory ? namedTile : imageTile,
          choiceStyles.choice,
          isActive && choiceStyles.selected,
          textOnlyCategory ? choiceStyles.textChoice : "text-ellipsis",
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
        {item.type === "material" ? (
          <Swatch effect={item.material} light={defaultLight} />
        ) : isFont ? (
          fontThumbnail(item) ? (
            <img src={fontThumbnail(item)} alt="" draggable={false} />
          ) : (
            <FontOptionSample item={item} />
          )
        ) : item.color ? (
          !item.color.includes(",") || item.color.includes("gradient") ? (
            <span aria-hidden="true" className="size-full" style={{ background: item.color }} />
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
          <span
            aria-hidden="true"
            className="absolute! inset-0 flex size-full items-center justify-center bg-white/60 text-[20px] text-[#262626]"
          >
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
  const buyer = useContext(InlineNativePurchaseContext);
  const admin = useContext(AdminCampaignPreviewContext);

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
      classNames={buyer || admin ? { popup: { root: buyerStyles.BuyerDropdown } } : undefined}
      optionRender={(option) => {
        const item = option.data as T;
        const thumbnail = resourceThumbnail(item);
        const hasThumbnail =
          showThumbnails !== "0" &&
          !!(thumbnail || item.type === "font" || item.type === "material" || item.color);
        const name = (
          <div
            className={
              hasThumbnail
                ? "ms-2.5 flex-1 overflow-hidden whitespace-normal [overflow-wrap:break-word]"
                : "flex-1 truncate"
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
                className={imageTile + " my-[5px]!"}
                data-native-option-preview=""
                dir={direction}
              >
                {item.type === "material" ? (
                  <Swatch effect={item.material} light={defaultLight} />
                ) : item.type === "font" ? (
                  fontThumbnail(item) ? (
                    <img
                      src={fontThumbnail(item)}
                      className="size-[50px] object-contain"
                      alt={item.name}
                    />
                  ) : (
                    <FontOptionSample item={item} />
                  )
                ) : item.color ? (
                  !item.color.includes(",") ? (
                    <div className="size-full" style={{ backgroundColor: item.color }} />
                  ) : (
                    <MulticolorThumbnail value={item.color} />
                  )
                ) : thumbnail ? (
                  <img src={thumbnail} className="size-[50px] object-contain" alt={item.name} />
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
