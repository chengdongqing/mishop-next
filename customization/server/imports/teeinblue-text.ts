import type { RecordValue } from "./teeinblue-source.ts";
import { normalizeTextDateFormat, parseSourceTextDate } from "../../contracts/text-date-formats.ts";

type Warning = (code: string, message: string) => void;
function sourceString(value: unknown, max: number): string | undefined {
  return typeof value === "string"
    ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").slice(0, max)
    : undefined;
}
function explicitNumber(value: unknown) {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value)
        ? Number(value)
        : NaN;
  return Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER ? n : undefined;
}
/** Source typography selection; explicit Google wins over stale inactive custom fields. */
export function sourceFontMetadata(l: RecordValue) {
  const typography =
    l.typography && typeof l.typography === "object" && !Array.isArray(l.typography)
      ? (l.typography as RecordValue)
      : {};
  const custom =
    l.custom_font && typeof l.custom_font === "object" && !Array.isArray(l.custom_font)
      ? (l.custom_font as RecordValue)
      : {};
  // Inactive source custom-font objects often carry stale default size 100.
  const declaredType =
    typeof l.typography_type === "string" ? l.typography_type.trim().toLowerCase() : "";
  const google =
    declaredType === "google" ||
    ((l.typography_type === undefined || l.typography_type === null || l.typography_type === "") &&
      !custom.family &&
      !custom.url &&
      typeof typography.family === "string" &&
      Boolean(typography.family.trim()));
  const active =
    google || (!custom.family && !custom.url && declaredType !== "custom") ? typography : custom;
  const selectedSize = explicitNumber(active.size);
  const size =
    selectedSize !== undefined && selectedSize >= 1 && selectedSize <= 600 ? selectedSize : 36;
  return {
    active,
    google,
    size,
    family: sourceString(active.family, 150),
    variant: sourceString(active.variant, 80),
    variantProvided:
      active.variant !== undefined && active.variant !== null && active.variant !== "",
  };
}
export function textSourceMetadata(l: RecordValue, warn: Warning) {
  const fallback = sourceString(l.form_label || l.name, 150) || "Text";
  let text = sourceString(l.text, 10000) ?? sourceString(l.default_value, 10000) ?? fallback;
  if (typeof l.text === "string" && l.text.length > 10000)
    warn("text-default-limit", "来源默认文字超过限制，已截断供核对");
  let inputType = 1;
  const rawType =
    typeof l.form_input_type === "string" ? l.form_input_type.toLowerCase().trim() : undefined;
  const declaredRaw = l.form_input_date_format;
  const declared = normalizeTextDateFormat(declaredRaw);
  if (declaredRaw !== undefined && !declared)
    warn("date-format-unsupported", "来源日期格式不受支持，请在本地核对");
  const literal = parseSourceTextDate(text, declared);
  const explicitDate =
    rawType === "date" || rawType === "date_picker" || (!rawType && l.form_type === "date");
  // The source control enum is authoritative. Never infer from label,
  // name, default text, year, placeholder or date-shaped literal.
  if (explicitDate) {
    inputType = 3;
    if (literal) text = literal.iso;
    else if (text)
      warn("date-default-ambiguous", "默认值不是可确定的完整日期；保留示例文字，不填造日期");
  } else if (rawType === "number") inputType = 2;
  else if (rawType === "english") inputType = 4;
  else if (rawType && rawType !== "text")
    warn("text-input-unsupported", "来源输入模式不受支持，保留普通文本供核对");
  const textDataFormat = inputType === 3 ? declared || literal?.format || "MM/DD/YYYY" : undefined;
  const min = explicitNumber(l.form_number_min ?? l.number_min),
    max = explicitNumber(l.form_number_max ?? l.number_max);
  const bounds =
    inputType === 2 && min !== undefined && max !== undefined && min > max
      ? (warn("text-number-bounds", "来源最小值大于最大值，请核对"), {})
      : inputType === 2
        ? {
            ...(min !== undefined && { numberMin: min }),
            ...(max !== undefined && { numberMax: max }),
          }
        : {};
  const prefix = sourceString(l.form_prefix ?? l.prefix, 200),
    suffix = sourceString(l.form_suffix ?? l.suffix, 200);
  const affixEnabled = l.prefix_suffix_enabled === true;
  // Exact enabled flag is authoritative; warn if the source sample also contains an affix.
  if (affixEnabled && ((prefix && text.startsWith(prefix)) || (suffix && text.endsWith(suffix))))
    warn("text-affix-overlap", "来源示例已包含相同前后缀；请核对以免重复");
  const useAffix = affixEnabled;
  const parse =
    ({ lowercase: 2, uppercase: 3, capitalize: 4 } as Record<string, number>)[
      String(l.form_text_case ?? l.input_case)
    ] || 1;
  const remark = sourceString(l.form_remark ?? l.form_hint, 500);
  const font = sourceFontMetadata(l);
  const width = explicitNumber(l.autoscale_width ?? l.fixed_width ?? l.max_width);
  if (l.autoscale_enabled === true && !(width && width > 0 && width <= 12000))
    warn("text-autoscale-bounds", "来源启用自动缩放但最大宽度未公开，未虚构宽度");
  if (l.form_input_type === "custom_rules" || l.form_input_type === "custom")
    warn("text-custom-rules", "来源自定义字符规则未完整公开，未冒充已支持；请在本地核对");
  if (l.show_in_cart === false)
    warn("text-cart-display", "来源隐藏购物车定制信息，原生系统保留订单所需文字，需核对展示策略");
  if (typeof l.form_default_value === "string" && l.form_default_value !== text)
    warn("text-buyer-default", "来源单独的买家预填值与画布默认文字不同，请在本地核对");
  return {
    text,
    inputType,
    textDataFormat,
    setting: {
      inputParse: parse,
      ...bounds,
      ...(typeof l.allow_emoji === "boolean" && { allowEmoji: l.allow_emoji }),
      ...(prefix !== undefined && { frontText: prefix }),
      ...(suffix !== undefined && { suffixText: suffix }),
      ...(typeof l.prefix_suffix_enabled === "boolean" ? { presuffixAuto: useAffix } : {}),
      ...(remark !== undefined && { remark }),
    },
    base:
      l.autoscale_enabled === true && width && width > 0 && width <= 12000
        ? { scaleOn: true, fixedWidth: width }
        : {},
    font,
  };
}
