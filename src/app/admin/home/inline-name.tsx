"use client";
import { useState, useRef, useContext, type ReactNode } from "react";
import { PencilSquareIcon, LanguageIcon } from "@heroicons/react/24/outline";
import AdminModal from "@/components/admin/admin-modal";
import LocalizedTextInput, {
  LocalizedEditingLanguageContext,
} from "@/components/admin/localized-text-input";
import { localeDirection } from "@/i18n/locales";
import type { Locale } from "@/types/common";
import { useAdminT } from "@/i18n/admin/client";
import {
  DEFAULT_CONTENT_LOCALE,
  localizedContent,
  getLocalizedFieldTranslations,
  setLocalizedFieldTranslations,
  type LocalizedContentTranslations,
} from "@/i18n/localized-content";
import { AdminRowAction } from "@/components/admin/row-actions";
const focusInlineInput = (input: HTMLInputElement | null) => {
  input?.focus();
  input?.select();
};
/** Renaming is a local draft edit; the input never calls a server action. */
export default function InlineName({
  value,
  translations,
  onTranslations,
  label,
  disabled = false,
  selected,
  onSelect,
  onRename,
  details,
  fill = false,
}: {
  value: string;
  translations?: LocalizedContentTranslations | null;
  onTranslations?: (name: string, translations: LocalizedContentTranslations) => void;
  label: string;
  disabled?: boolean;
  selected?: boolean;
  onSelect?: () => void;
  onRename: (name: string) => void;
  details?: ReactNode;
  fill?: boolean;
}) {
  const t = useAdminT();
  const scope = useContext(LocalizedEditingLanguageContext);
  const locale = scope?.locale ?? DEFAULT_CONTENT_LOCALE;
  const [editing, setEditing] = useState<string | null>(null);
  const [editingLocale, setEditingLocale] = useState<Locale>(DEFAULT_CONTENT_LOCALE);
  const visibleName = localizedContent(value, translations, "name", locale);
  function beginEditing() {
    setEditingLocale(locale);
    setEditing(
      locale === DEFAULT_CONTENT_LOCALE
        ? value
        : (getLocalizedFieldTranslations(translations, "name")[locale] ?? ""),
    );
  }
  const [localized, setLocalized] = useState<
    { base: string; translations: LocalizedContentTranslations } | undefined
  >();
  const display = useRef<HTMLButtonElement>(null);
  const restoreFocus = () => requestAnimationFrame(() => display.current?.focus());
  function commit() {
    const next = editing?.trim();
    if (editingLocale !== DEFAULT_CONTENT_LOCALE && onTranslations) {
      const values = getLocalizedFieldTranslations(translations, "name");
      if ((values[editingLocale] ?? "") !== (next ?? "")) {
        if (next) values[editingLocale] = next;
        else delete values[editingLocale];
        onTranslations(value, setLocalizedFieldTranslations(translations, "name", values));
      }
    } else if (next && next !== value) onRename(next);
    setEditing(null);
  }
  const editor =
    editing !== null ? (
      <input
        ref={focusInlineInput}
        aria-label={label}
        value={editing}
        dir={localeDirection(editingLocale)}
        maxLength={100}
        size={Math.max(6, Math.min(16, editing.length))}
        className={
          "min-w-0 max-w-44 rounded-md border border-[var(--admin-accent,#be4900)] bg-[var(--admin-surface,#fff)] px-2 py-1 text-sm font-medium outline-none " +
          (fill ? "w-full" : "")
        }
        onChange={(event) => setEditing(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
            restoreFocus();
          } else if (event.key === "Escape") {
            event.preventDefault();
            setEditing(null);
            restoreFocus();
          }
        }}
      />
    ) : null;
  if (editor)
    return fill ? (
      <span className="min-w-0 flex-1 py-2">
        {editor}
        {details}
      </span>
    ) : (
      editor
    );
  return (
    <span
      className={"group/name inline-flex min-w-0 items-center gap-0.5 " + (fill ? "flex-1" : "")}
    >
      <button
        type="button"
        ref={display}
        disabled={disabled}
        aria-pressed={selected}
        onClick={onSelect}
        onDoubleClick={beginEditing}
        className={
          "cursor-pointer text-inherit font-medium focus-visible:outline-2 " +
          (fill ? "min-w-0 flex-1 py-3 text-start" : "whitespace-nowrap py-1.5")
        }
      >
        {fill ? <span className="block truncate text-sm">{visibleName}</span> : visibleName}
        {details}
      </button>
      <span className="flex items-center [@media(hover:hover)]:opacity-0 group-hover/name:opacity-100 group-focus-within/name:opacity-100">
        <AdminRowAction
          label={label}
          disabled={disabled}
          icon={<PencilSquareIcon className="size-3.5" />}
          onClick={() => {
            onSelect?.();
            beginEditing();
          }}
        />
        {onTranslations && !scope && (
          <AdminRowAction
            label={t("localizedContent.language")}
            disabled={disabled}
            icon={<LanguageIcon className="size-3.5" />}
            onClick={() => setLocalized({ base: value, translations: translations ?? {} })}
          />
        )}
      </span>
      {localized && (
        <AdminModal
          open
          title={label}
          width={480}
          onCancel={() => setLocalized(undefined)}
          onOk={() => {
            if (!localized.base.trim()) return;
            onTranslations?.(localized.base.trim(), localized.translations);
            setLocalized(undefined);
          }}
          okButtonProps={{ disabled: !localized.base.trim() }}
        >
          <LocalizedTextInput
            label={label}
            value={localized.base}
            translations={getLocalizedFieldTranslations(localized.translations, "name")}
            onChange={(base, values) =>
              setLocalized({
                base,
                translations: setLocalizedFieldTranslations(localized.translations, "name", values),
              })
            }
            required
            maxLength={100}
          />
        </AdminModal>
      )}
    </span>
  );
}
