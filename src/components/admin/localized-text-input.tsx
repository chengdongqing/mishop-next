"use client";

import { Input, Select } from "antd";
import { createContext, useContext, useId, useRef, useState, type ComponentRef } from "react";
import { useAdminT } from "@/i18n/admin/client";
import { languageOptions, localeDirection } from "@/i18n/locales";
import {
  DEFAULT_CONTENT_LOCALE,
  normalizeLocalizedTextTranslations,
  type LocalizedTextTranslations,
} from "@/i18n/localized-content";
import type { Locale } from "@/types/common";
import AdminAntdProvider from "./antd-provider";

/** Optional scope for a form that edits all of its localized fields together. */
export const LocalizedEditingLanguageContext = createContext<{
  locale: Locale;
  setLocale: (locale: Locale) => void;
} | null>(null);

export function EditingLanguagePicker({
  locale,
  setLocale,
  label,
  disabled,
  filled,
}: {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  label: string;
  disabled?: boolean;
  filled?: (locale: Locale) => boolean;
}) {
  const t = useAdminT();
  const current = languageOptions.find((option) => option.key === locale)!;
  const options = languageOptions.map((option) => ({
    value: option.key,
    label: (
      <span className="flex min-w-0 items-center justify-between gap-3">
        <span dir={localeDirection(option.key)}>{option.label}</span>
        {option.key !== DEFAULT_CONTENT_LOCALE && filled && (
          <span className="shrink-0 text-xs opacity-65">
            {filled(option.key)
              ? "✓ " + t("localizedContent.completed")
              : t("localizedContent.missing")}
          </span>
        )}
      </span>
    ),
  }));
  return (
    <Select<Locale>
      value={locale}
      disabled={disabled}
      aria-label={label}
      className="w-[118px] shrink-0"
      style={{ height: "var(--localized-control-height, 36px)", boxSizing: "border-box" }}
      popupMatchSelectWidth={false}
      getPopupContainer={(trigger) => trigger.closest("dialog") ?? document.body}
      options={options}
      onChange={setLocale}
      labelRender={() => (
        <span className="inline-flex items-center gap-1.5">
          <span dir={localeDirection(locale)}>{current.label}</span>
          {filled && (
            <span
              className={
                filled(locale)
                  ? "size-1.5 rounded-full bg-emerald-500"
                  : "size-1.5 rounded-full bg-gray-400"
              }
              aria-hidden="true"
            />
          )}
        </span>
      )}
    />
  );
}
export type LocalizedTextInputProps = {
  /** Existing default field, usually Simplified Chinese. */
  value: string;
  translations?: LocalizedTextTranslations | null;
  onChange: (value: string, translations: LocalizedTextTranslations) => void;
  /** Accessible label of the selected-language input. Render a form label
   * outside this component as appropriate to the surrounding form. */
  label: string;
  /** In a page scope, show its single shared picker beside this field. */
  pageLanguage?: boolean;
  multiline?: boolean;
  rows?: number;
  maxLength?: number;
  translationMaxLength?: number;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  /** Lock only the canonical/base text; other languages remain editable. */
  baseReadOnly?: boolean;
  /** Retain existing product-specification undo/redo keyboard scope. */
  historyField?: boolean;
  name?: string;
  /** Convenient for a single-field translation map. Multi-field forms should
   * merge their per-row JSON at the parent instead. */
  translationsName?: string;
  className?: string;
  placeholder?: string;
  id?: string;
};

export function LocalizedTextInput({
  value,
  translations,
  onChange,
  label,
  pageLanguage = false,
  multiline = false,
  rows = 3,
  maxLength,
  translationMaxLength,
  required = false,
  disabled = false,
  readOnly = false,
  baseReadOnly = false,
  historyField = false,
  name,
  translationsName,
  className,
  placeholder,
  id,
}: LocalizedTextInputProps) {
  const t = useAdminT();
  const uid = useId();
  const inputId = id ?? uid;
  const hintId = uid + "-language-status";
  const input = useRef<ComponentRef<typeof Input> | ComponentRef<typeof Input.TextArea>>(null);
  const scope = useContext(LocalizedEditingLanguageContext);
  const [localLocale, setLocalLocale] = useState<Locale>(DEFAULT_CONTENT_LOCALE);
  const locale = scope?.locale ?? localLocale;
  const setLocale = scope?.setLocale ?? setLocalLocale;
  const translated = normalizeLocalizedTextTranslations(translations);
  const isDefault = locale === DEFAULT_CONTENT_LOCALE;
  // Display actual authored translation, never the resolved default, when
  // editing a non-default locale. Leaving it blank is deliberate fallback.
  const text = isDefault ? value : (translations?.[locale] ?? "");
  const current = languageOptions.find((option) => option.key === locale)!;
  const direction = localeDirection(locale);
  // One shared outer size avoids mismatched Ant controls when a parent form styles native fields.
  const controlHeight = "var(--localized-control-height, 36px)";
  const filled = (key: Locale) =>
    ((key === DEFAULT_CONTENT_LOCALE ? value : translated[key]) ?? "").trim().length > 0;
  const update = (next: string) => {
    const copy = { ...translated };
    if (isDefault) {
      // The default field is canonical and never duplicated into the JSON.
      onChange(next, copy);
    } else {
      if (next.trim()) copy[locale] = next;
      else if (!next) delete copy[locale];
      else copy[locale] = next; // keep in-progress whitespace while typing
      onChange(value, copy);
    }
  };
  const props = {
    id: inputId,
    value: text,
    disabled,
    readOnly: readOnly || (isDefault && baseReadOnly),
    required: required && isDefault,
    maxLength: isDefault ? maxLength : (translationMaxLength ?? maxLength),
    name: isDefault ? name : undefined,
    dir: direction,
    placeholder: isDefault ? placeholder : (placeholder ?? t("localizedContent.optionalHint")),
    "aria-label": label + " · " + current.label,
    "aria-describedby": hintId,
    "data-variant-history-field": historyField ? "" : undefined,
    style: {
      textAlign: direction === "rtl" ? ("right" as const) : ("left" as const),
      marginTop: 0,
      boxSizing: "border-box" as const,
      ...(multiline ? {} : { height: controlHeight }),
    },
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      update(event.target.value),
  };
  return (
    <AdminAntdProvider>
      <div
        className={
          "relative flex min-w-0 gap-2 " +
          (multiline ? "items-start " : "items-center ") +
          (className ?? "")
        }
        data-localized-text-input=""
      >
        <div className="min-w-0 flex-1">
          {multiline ? (
            <Input.TextArea
              {...props}
              rows={rows}
              ref={(node) => {
                input.current = node;
              }}
              className="w-full"
            />
          ) : (
            <Input
              {...props}
              ref={(node) => {
                input.current = node;
              }}
              className="w-full"
            />
          )}
        </div>
        {scope && pageLanguage && (
          <div
            className="shrink-0"
            data-localized-page-language=""
            onChange={(event) => event.stopPropagation()}
          >
            <EditingLanguagePicker
              locale={locale}
              setLocale={setLocale}
              disabled={disabled}
              label={t("localizedContent.language")}
            />
          </div>
        )}
        {!scope && (
          <EditingLanguagePicker
            locale={locale}
            setLocale={setLocale}
            disabled={disabled}
            label={t("localizedContent.language") + " · " + label}
            filled={filled}
          />
        )}
        <span id={hintId} className="sr-only">
          {filled(locale) ? t("localizedContent.completed") : t("localizedContent.missing")}
          {!isDefault ? " · " + t("localizedContent.optionalHint") : ""}
        </span>
        {name && !isDefault && (
          <input type="hidden" name={name} value={value} disabled={disabled} />
        )}
        {translationsName && (
          <input
            type="hidden"
            name={translationsName}
            value={JSON.stringify(translated)}
            disabled={disabled}
          />
        )}
        {required && !isDefault && !value.trim() && (
          <input
            aria-hidden="true"
            tabIndex={-1}
            disabled={disabled || readOnly}
            required
            value={value}
            onChange={() => undefined}
            style={{ position: "absolute", opacity: 0, width: 1, height: 1, pointerEvents: "none" }}
            onInvalid={(event) => {
              event.preventDefault();
              setLocale(DEFAULT_CONTENT_LOCALE);
              requestAnimationFrame(() => input.current?.focus());
            }}
          />
        )}
      </div>
    </AdminAntdProvider>
  );
}
export default LocalizedTextInput;
