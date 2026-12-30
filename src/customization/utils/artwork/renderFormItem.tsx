import { normalizeCurrencyDisplaySymbol } from "@/i18n/currency";
import {
  ButtonRadio,
  ColorButton,
  ColorSelect,
  ImageSelect,
  ImageUpload,
  LocationPicker,
  PureSelect,
  SongSelect,
} from "@pod/components";
import { imageUploadStyles as styles } from "@pod/components/ImageUpload/image-upload-classes";
import { useFormContext } from "@pod/contexts/front/FormContext";
import { useFrontContext } from "@pod/contexts/front/FrontContext";
import { createCustomizationFees } from "@pod/hooks/front";
import { createAdditionalProductFees } from "@pod/hooks/front/usePreviewJson";
import { IArtwork, IArtworkSong, IArtworkTemplate } from "@pod/types/artwork";
import { IFormGroup, IFormItem } from "@pod/types/preview";
import { IResource } from "@pod/types/resource";
import { ILanguagePack } from "@pod/types/translate";
import { transformText } from "@pod/utils/artwork/textLayerUtils";
import { Form, Input, InputNumber, Row, Switch } from "antd";
import type { CSSProperties } from "react";
import Decimal from "decimal.js";
import { Suspense, useContext, useEffect, useMemo } from "react";
import { InlineNativePurchaseContext } from "@pod/features/native-product-preview/InlineNativePurchaseContext";

interface Props {
  formItem: IFormItem;
  formGroup: IFormGroup;
  direction?: string;
  onChange?: (groupKey: string, itemKey: string, value: unknown) => void;
}

/**
 * 渲染定制表单项
 */
export default function renderFormItem({ formItem, formGroup, direction, onChange }: Props) {
  if (formItem.type === "switch") {
    const s = formItem.switch!;
    const { layer } = formGroup;

    return (
      <Row align={"middle"}>
        <Switch
          checked={formItem.value !== false}
          style={{
            marginRight: direction === "rtl" ? undefined : "1rem",
            marginLeft: direction === "rtl" ? "1rem" : undefined,
          }}
          onChange={(value) => {
            formItem.value = value;
            const pending = formItem.updateLayer(value);
            onChange?.(formGroup.key, formItem.key, value);
            if (pending)
              void pending.then(() => onChange?.(formGroup.key, formItem.key, formItem.value));

            if (!layer.__cached_form_items) {
              layer.__cached_form_items = {};
            }
            layer.__cached_form_items[formItem.key] = formItem.value;
          }}
        />

        {s.label && <div style={{ width: "calc(100% - 54px)" }}>{s.label}</div>}
      </Row>
    );
  }

  const switchOption = formGroup.children.find((item) => {
    return item.type === "switch";
  });
  const visible = !switchOption || switchOption.value !== false;
  if (!visible) {
    return null;
  }

  return formItem.label ? (
    <Form.Item label={formItem.label} style={{ marginBottom: 0 }}>
      {render(formItem, formGroup, onChange)}
    </Form.Item>
  ) : (
    render(formItem, formGroup, onChange)
  );
}

function render(
  formItem: IFormItem,
  formGroup: IFormGroup,
  onValueChange?: (groupKey: string, itemKey: string, value: unknown) => void,
) {
  const select = formItem.select!;
  const input = formItem.input!;
  const { layer } = formGroup;

  function handleValueChange() {
    if (!layer.__cached_form_items) {
      layer.__cached_form_items = {};
    }
    layer.__cached_form_items[formItem.key] = formItem.value;

    onValueChange?.(formGroup.key, formItem.key, formItem.value);
  }

  switch (formItem.type) {
    case "imageSelect":
      const options = select.options as IResource[];

      return (
        <ImageSelect
          options={options}
          dropdownMode={select.dropdownMode}
          placeholder={formItem.placeholder}
          showTooltip={select.showTooltip}
          tooltipType={select.tooltipType}
          showThumbnails={select.showThumbnails}
          allowUnselect={select.allowUnselect}
          value={formItem.value as number}
          onChange={async (item) => {
            if (!item && formItem.key.endsWith("group")) {
              return;
            }

            formItem.value = item?.id;
            await formItem.updateLayer(item);
            handleValueChange();
          }}
        />
      );

    case "select":
      return (
        <PureSelect
          options={select.options}
          placeholder={formItem.placeholder}
          value={formItem.value as number}
          onChange={async (option) => {
            formItem.value = option.id;
            await formItem.updateLayer(option);
            handleValueChange();
          }}
        />
      );

    case "input":
      return (
        <>
          <Input
            allowClear
            maxLength={input.limit}
            showCount={!!input.limit}
            placeholder={formItem.placeholder}
            style={{ textTransform: input.transform }}
            value={formItem.value as string}
            onChange={async (e) => {
              let { value } = e.target;
              // 大小写转换
              value = transformText1(value, formItem);

              // 过滤表情（如果需要）
              value = input.allowEmoji ? value : filterEmoji(value);
              // 过滤非英文（如果需要）
              value = input.englishOnly ? filterEnglish(value) : value;
              if (input.customRegex) {
                value = value.replace(input.customRegex, "");
              }

              formItem.value = value;
              // Apply synchronous layer changes before publishing; async work
              // gets a second publish only if the session actually changed.
              const pending = formItem.updateLayer(formItem.value);
              handleValueChange();
              await pending;
              // 上一行代码可能会重新计算字体大小，再次触发渲染以应用新字体大小
              handleValueChange();
            }}
          />
          {!!input?.remark && <div className={styles.remark}>{input.remark}</div>}
        </>
      );

    case "numberInput":
      return (
        <>
          <InputNumber
            maxLength={input.limit}
            min={input.min === 0 ? 0 : (input.min ?? Number.MIN_SAFE_INTEGER)}
            max={input.max === 0 ? 0 : (input.max ?? Number.MAX_SAFE_INTEGER)}
            style={{ width: "100%" }}
            placeholder={formItem.placeholder}
            value={formItem.value as number}
            onChange={(value) => {
              formItem.value = value;
              const pending = formItem.updateLayer(formItem.value);
              handleValueChange();
              if (pending) void pending.then(handleValueChange);
            }}
          />
          {!!input?.remark && <div className={styles.remark}>{input.remark}</div>}
        </>
      );

    case "textarea":
      return (
        <>
          <Input.TextArea
            allowClear
            showCount={!!input.limit}
            style={{
              textTransform: input.transform,
              direction: input.direction,
            }}
            maxLength={input.limit}
            autoSize={{ minRows: input.minRows ?? 3 }}
            placeholder={formItem.placeholder}
            value={formItem.value as string}
            onChange={async (e) => {
              let { value } = e.target;
              // 大小写转换（如果需要）
              value = transformText1(value, formItem);

              // 过滤表情符号（如果需要）
              value = input.allowEmoji ? value : filterEmoji(value);
              // 判断是否超出换行限制（如果需要）
              if (input.lineLimit && !isWithinLineLimit(value, input.lineLimit)) {
                return;
              }

              formItem.value = value;
              // Apply synchronous layer changes before publishing; async work
              // gets a second publish only if the session actually changed.
              const pending = formItem.updateLayer(formItem.value);
              handleValueChange();
              await pending;
              // 上一行代码可能会重新计算字体大小，再次触发渲染以应用新字体大小
              handleValueChange();
            }}
          />
          {!!input?.remark && <div className={styles.remark}>{input.remark}</div>}
        </>
      );

    case "date":
      return (
        <>
          <Input
            allowClear
            type={"date"}
            prefix={input.prefix}
            suffix={input.suffix}
            placeholder={formItem.placeholder}
            value={formItem.value as string}
            onChange={(e) => {
              formItem.value = e.target.value;
              const pending = formItem.updateLayer(formItem.value);
              handleValueChange();
              if (pending) void pending.then(handleValueChange);
            }}
          />
          {!!input?.remark && <div className={styles.remark}>{input.remark}</div>}
        </>
      );

    case "colorSelect":
      return (
        <ColorSelect
          options={select.options as IResource[]}
          value={formItem.value as number}
          showTooltip={select.showTooltip as boolean}
          onChange={(res) => {
            formItem.value = res.id;
            const pending = formItem.updateLayer(res);
            handleValueChange();
            if (pending) void pending.then(handleValueChange);
          }}
        />
      );

    case "color":
      return (
        <ColorButton
          value={formItem.value as string}
          onChange={(color) => {
            formItem.value = color;
            const pending = formItem.updateLayer(color);
            handleValueChange();
            if (pending) void pending.then(handleValueChange);
          }}
        />
      );

    case "radio":
      return (
        <ButtonRadio
          options={select.options}
          value={formItem.value as number}
          allowUnselect={select.allowUnselect}
          onChange={async (res) => {
            if (!res && formItem.key.endsWith("group")) {
              return;
            }

            formItem.value = res?.id;
            await formItem.updateLayer(res);
            handleValueChange();
          }}
        />
      );

    case "imageUpload":
      return (
        <Suspense>
          <ImageUpload
            layer={formGroup.layer}
            cropEnabled={formItem.upload!.cropEnabled}
            repositionEnabled={formItem.upload!.repositionEnabled}
            onChange={(url) => {
              formItem.value = url;
              const pending = formItem.updateLayer(url);
              handleValueChange();
              if (pending) void pending.then(handleValueChange);
            }}
            onFileChange={(type) => {
              onValueChange?.(formGroup.key, formItem.key, type);
            }}
          />
        </Suspense>
      );

    case "songSelect":
      return (
        <Suspense>
          <SongSelect
            layer={formGroup.layer}
            placeholder={formItem.placeholder}
            value={formItem.value as IArtworkSong}
            onChange={(option) => {
              formItem.value = option;
              const pending = formItem.updateLayer(option);
              handleValueChange();
              if (pending) void pending.then(handleValueChange);
            }}
          />
        </Suspense>
      );

    case "locationPicker":
      return (
        <Suspense>
          <LocationPicker
            layer={formGroup.layer}
            onChange={(value) => {
              formItem.value = value;
              const pending = formItem.updateLayer(value);
              handleValueChange();
              if (pending) void pending.then(handleValueChange);
            }}
          />
        </Suspense>
      );
  }
}

// 匹配表情正则
const emojiRegex = /[\uD83C-\uDBFF\uDC00-\uDFFF]|\p{Extended_Pictographic}/gu;

/**
 * 过滤表情
 */
function filterEmoji(value: string) {
  return value.replace(emojiRegex, "");
}

/**
 * 过滤非英文(支持日耳曼语系)
 */
function filterEnglish(value: string) {
  return value.replace(/[^\u00C0-\u00FFA-Za-z\s]/g, "");
}

/**
 * 是否在限制的行数内
 */
function isWithinLineLimit(value: string, maxLines: number) {
  const lines = value.split("\n");
  return lines.length <= maxLines;
}

function transformText1(value: string, formItem: IFormItem) {
  if ((formItem.type === "input" || formItem.type === "textarea") && formItem.input?.transform) {
    const type = (function () {
      switch (formItem.input?.transform) {
        case "lowercase":
          return 2;
        case "uppercase":
          return 3;
        case "capitalize":
          return 4;
      }
    })();
    return transformText(value, type);
  }

  return value;
}

/**
 * 模板选择的表单项
 */
export const TemplateFormItem = function ({
  artwork,
  templates,
  templateId,
  onChange,
}: {
  artwork: IArtwork | null;
  templates: IArtworkTemplate[];
  templateId: number | null;
  onChange(id: number): void;
}) {
  const { direction } = useFormContext();
  const options = useMemo(() => {
    return templates.map((item) => {
      const suffix =
        item.custom_price && Number(item.custom_price)
          ? ` + ${templateFees(Number(item.custom_price), item.currency_symbol!, direction!)}`
          : "";

      return {
        ...item,
        suffix,
        name: item.name + suffix,
      };
    });
  }, [templates, templates.length]);

  const template = useMemo(() => {
    return options.find((item) => item.id === templateId);
  }, [options, templateId]);

  // 当缓存的模板不存在时，默认选择第一个
  if (!template) {
    templateId = options[0]?.id;
  }

  // 模板费用价格汇率转换
  function templateFees(price: number, symbol: string, direction: string) {
    const decimal = new Decimal(price).mul(window.phpData?.currency_curr.exchange_rate || 1);
    const sum = decimal.isInteger() ? decimal.toNumber() : decimal.toFixed(2);
    const currency_symbol = normalizeCurrencyDisplaySymbol(
      window.phpData?.currency_curr.currency_symbol || symbol,
    );
    if (direction === "rtl") {
      return `${sum}${currency_symbol}`;
    }
    return `${currency_symbol}${sum}`;
  }

  function handleSelectChange(item: IArtworkTemplate | undefined) {
    if (item) onChange(item.id);
  }

  function renderSelect(type: number = 1, thumbnailUrl?: string, placeholder?: string) {
    if (thumbnailUrl) {
      return (
        <ImageSelect
          options={options}
          value={templateId}
          allowUnselect={false}
          onChange={handleSelectChange}
        />
      );
    } else if (type === 0) {
      return (
        <ButtonRadio
          options={options}
          value={templateId}
          allowUnselect={false}
          onChange={handleSelectChange}
        />
      );
    } else if (type === 1) {
      return (
        <PureSelect
          options={options}
          placeholder={placeholder}
          value={templateId}
          onChange={(option) => {
            handleSelectChange(option as IArtworkTemplate);
          }}
        />
      );
    }
  }

  return (
    <Form.Item
      label={
        <div>
          {artwork?.plan_config?.title || artwork?.name}
          <span
            style={{
              color: "red",
              marginRight: direction === "rtl" ? "0.4rem" : undefined,
              marginLeft: direction === "rtl" ? undefined : "0.4rem",
            }}
          >
            *
          </span>
        </div>
      }
    >
      {renderSelect(
        artwork?.plan_config?.type as number,
        templates.find((template) => template.thumb_image_url)?.thumb_image_url,
        artwork?.plan_config?.placeholder,
      )}
    </Form.Item>
  );
};

/**
 * 显示定制费用
 */
export function CustomizationFee({
  templates,
  templateId,
  filteredGroups,
}: {
  templates: IArtworkTemplate[];
  templateId: number | null;
  filteredGroups: IFormGroup[];
}) {
  const { direction, langData } = useFormContext();

  // 当缓存的模板不存在时，默认选择第一个
  const template = useMemo(() => {
    return templates.find((item) => item.id === templateId) ?? templates[0];
  }, [templates, templateId]);

  // 定制费用
  const customizeFees = useMemo(() => {
    return template ? createCustomizationFees(template, template.layers, filteredGroups) : [];
  }, [template, filteredGroups]);

  // 总费用
  const totalFee = useMemo(() => {
    const sum = customizeFees?.reduce((sum, item) => {
      return sum.plus(
        new Decimal(item.price).mul(window.phpData?.currency_curr.exchange_rate || 1),
      );
    }, new Decimal(0));
    // 非整数最多保留2位小数
    return Number(sum.isInteger() ? sum.toNumber() : sum.toFixed(2));
  }, [customizeFees]);

  if (!template || !totalFee) {
    return null;
  }

  // 货币符号
  const currencySymbol: string =
    window.phpData?.currency_curr.currency_symbol || template.currency_symbol || "$";

  return (
    <div style={{ fontWeight: "bold", color: "red", fontSize: "1.4rem" }}>
      {langData?.translate.customize_price || "Total customize fee"}:&nbsp;
      <span
        style={{
          unicodeBidi: "bidi-override",
          direction: "ltr",
        }}
      >
        {direction === "rtl"
          ? totalFee + normalizeCurrencyDisplaySymbol(currencySymbol)
          : normalizeCurrencyDisplaySymbol(currencySymbol) + totalFee}
      </span>
    </div>
  );
}

export function useArtworkCustomizationFees({
  artworkId,
  currentTemplate,
  filteredGroups,
}: {
  artworkId: number;
  currentTemplate: IArtworkTemplate | null;
  filteredGroups: IFormGroup[];
}) {
  const { customizeFees } = useFrontContext();

  // 定制费用明细
  const customizationFees = useMemo(() => {
    return currentTemplate
      ? createCustomizationFees(currentTemplate, currentTemplate.layers, filteredGroups)
      : [];
  }, [currentTemplate, filteredGroups]);

  // 总费用
  const totalFee = useMemo(() => {
    const sum = customizationFees?.reduce((sum, item) => {
      return sum.plus(
        new Decimal(item.price).mul(window.phpData?.currency_curr.exchange_rate || 1),
      );
    }, new Decimal(0));
    // 非整数最多保留2位小数
    return Number(sum.isInteger() ? sum.toNumber() : sum.toFixed(2));
  }, [customizationFees]);

  useEffect(() => {
    customizeFees[artworkId] = totalFee;

    return () => {
      delete customizeFees[artworkId];
    };
  }, [totalFee]);
}

export function useArtworkAdditionalProductFees({
  artworkId,
  currentTemplate,
  filteredGroups,
}: {
  artworkId: number;
  currentTemplate: IArtworkTemplate | null;
  filteredGroups: IFormGroup[];
}) {
  const { additionalProductFees } = useFrontContext();

  // 附加商品明细
  const additionalFees = useMemo(() => {
    return currentTemplate ? createAdditionalProductFees(filteredGroups) : [];
  }, [currentTemplate, filteredGroups]);

  // 总费用
  const totalFee = useMemo(() => {
    const sum = additionalFees?.reduce((sum, item) => {
      return sum.plus(
        new Decimal(item.price).mul(window.phpData?.currency_curr.exchange_rate || 1),
      );
    }, new Decimal(0));
    return sum.toNumber();
  }, [additionalFees]);

  useEffect(() => {
    additionalProductFees[artworkId] = totalFee;

    return () => {
      delete additionalProductFees[artworkId];
    };
  }, [totalFee]);
}

export function CustomizationFee1({
  direction,
  langData,
}: {
  direction?: NonNullable<CSSProperties["direction"]>;
  langData?: ILanguagePack;
}) {
  const { customizeFees, additionalProductFees } = useFrontContext();
  const onEstimate = useContext(InlineNativePurchaseContext)?.onEstimate;

  const values = Object.values(customizeFees).reduce((acc, curr) => acc + curr, 0);
  const values1 = Object.values(additionalProductFees).reduce((acc, curr) => acc + curr, 0);

  // 总定制费用
  const totalFee = useMemo(() => {
    const sum = Object.values(customizeFees).reduce((sum, item) => {
      return new Decimal(item).plus(sum);
    }, new Decimal(0));
    // 非整数最多保留2位小数
    return Number(sum.isInteger() ? sum.toNumber() : sum.toFixed(2));
  }, [values]);

  // 总附加商品费用
  const totalAdditionalProductFee = useMemo(() => {
    const sum = Object.values(additionalProductFees).reduce((sum, item) => {
      return new Decimal(item).plus(sum);
    }, new Decimal(0));
    return sum.toNumber();
  }, [values1]);

  /**
   * 共享给父页面
   */
  useEffect(() => {
    window.pod_customizeFee = new Decimal(totalFee)
      .plus(new Decimal(totalAdditionalProductFee))
      .toNumber();
  }, [totalFee, totalAdditionalProductFee]);

  useEffect(() => {
    onEstimate?.(new Decimal(totalFee).plus(totalAdditionalProductFee).toNumber());
  }, [onEstimate, totalFee, totalAdditionalProductFee]);

  if (onEstimate || !totalFee) {
    return null;
  }

  // 货币符号
  const currencySymbol: string = window.phpData?.currency_curr.currency_symbol || "$";

  return (
    <div style={{ fontWeight: "bold", color: "red", fontSize: "1.4rem" }}>
      {langData?.translate.customize_price || "Total customize fee"}:&nbsp;
      <span
        style={{
          unicodeBidi: "bidi-override",
          direction: "ltr",
        }}
      >
        {direction === "rtl"
          ? totalFee + normalizeCurrencyDisplaySymbol(currencySymbol)
          : normalizeCurrencyDisplaySymbol(currencySymbol) + totalFee}
      </span>
    </div>
  );
}
