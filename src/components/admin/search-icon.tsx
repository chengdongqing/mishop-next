"use client";

import { LoadingIcon } from "@/components/icons/loading-icon";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { Input, type InputRef } from "antd";
import { useAdminT } from "@/i18n/admin/client";
import type { ComponentProps, KeyboardEvent, ReactNode, RefObject } from "react";
import { useRef } from "react";

function clearSearchWithEscape(event: KeyboardEvent<HTMLInputElement>, field: InputRef | null) {
  if (event.defaultPrevented || event.key !== "Escape" || event.nativeEvent.isComposing) return;
  const clear = field?.nativeElement?.querySelector<HTMLButtonElement>(
    ".ant-input-clear-icon:not(.ant-input-clear-icon-hidden)",
  );
  if (!clear) return;
  event.preventDefault();
  event.stopPropagation();
  clear.click();
}
export function AdminSearchGlyph() {
  return (
    <span className="admin-search-glyph inline-flex items-center">
      <MagnifyingGlassIcon className="size-5" aria-hidden="true" />
    </span>
  );
}
/** The same real search button is used in GET forms and client-side lists. */
function SearchButton({
  submitLabel,
  disabled,
  pending,
  type = "submit",
  onClick,
}: {
  submitLabel: string;
  disabled?: boolean;
  pending?: boolean;
  type?: "submit" | "button";
  onClick?: () => void;
}) {
  return (
    <button
      type={type}
      aria-label={submitLabel}
      title={submitLabel}
      aria-busy={pending || undefined}
      disabled={disabled || pending}
      onClick={onClick}
      className="admin-search-native-submit"
    >
      {pending ? (
        <LoadingIcon aria-hidden="true" className="size-5" />
      ) : (
        <MagnifyingGlassIcon aria-hidden="true" className="size-5" />
      )}
    </button>
  );
}

/** AntD owns the input and IME. The submit icon and shell are identical everywhere. */
export function AdminSubmitSearch({
  onSearch,
  className,
  style,
  size: _size,
  loading,
  enterButton: _enterButton,
  onPressEnter,
  onClear,
  onKeyDown,
  ...props
}: ComponentProps<typeof Input.Search>) {
  const t = useAdminT();
  const field = useRef<InputRef>(null);
  const submit = () =>
    onSearch?.(field.current?.input?.value.trim() ?? "", undefined, { source: "input" });
  return (
    <div
      className={`admin-search-control admin-search-native-form ${className ?? ""}`}
      style={style}
    >
      <Input
        {...props}
        ref={field}
        variant="borderless"
        size="middle"
        className="admin-search-field"
        onClear={() => {
          onClear?.();
          onSearch?.("", undefined, { source: "clear" });
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          clearSearchWithEscape(event, field.current);
        }}
        onPressEnter={(event) => {
          if (event.nativeEvent.isComposing || props.disabled || loading) return;
          event.preventDefault();
          onPressEnter?.(event);
          submit();
        }}
      />
      <SearchButton
        type="button"
        submitLabel={props["aria-label"] ?? props.placeholder ?? t("common.search")}
        disabled={props.disabled}
        pending={loading}
        onClick={submit}
      />
    </div>
  );
}

export function AdminNativeSearchField({
  children,
  className,
  submitLabel,
  disabled,
  pending,
}: {
  children: ReactNode;
  className: string;
  submitLabel: string;
  disabled?: boolean;
  pending?: boolean;
}) {
  return (
    <div className={`admin-search-control admin-search-native-form ${className}`}>
      <label className="contents">{children}</label>
      <SearchButton submitLabel={submitLabel} disabled={disabled} pending={pending} />
    </div>
  );
}

type QueryInputRef = RefObject<HTMLInputElement | null>;

/** Uncontrolled GET form field: remount when the URL-backed query changes. */
export function AdminQueryField({
  inputRef,
  query,
  placeholder,
  label = placeholder,
  maxLength,
  submitLabel,
}: {
  inputRef: QueryInputRef;
  query: string;
  placeholder: string;
  label?: string;
  maxLength: number;
  submitLabel?: string;
}) {
  const t = useAdminT();
  const fieldRef = useRef<InputRef>(null);
  return (
    <AdminNativeSearchField
      submitLabel={submitLabel ?? t("common.search")}
      className="min-w-0 flex-1"
    >
      <Input
        allowClear
        variant="borderless"
        ref={(field) => {
          fieldRef.current = field;
          inputRef.current = field?.input ?? null;
        }}
        key={query}
        name="q"
        defaultValue={query}
        maxLength={maxLength}
        autoComplete="off"
        aria-label={label}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent outline-none"
        onClear={() => {
          const form = inputRef.current?.form;
          queueMicrotask(() => form?.requestSubmit());
        }}
        onKeyDown={(event) => clearSearchWithEscape(event, fieldRef.current)}
      />
    </AdminNativeSearchField>
  );
}
