"use client";

import { LoadingIcon } from "@/components/icons/loading-icon";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { Button, Input } from "antd";
import FormButton from "@/components/ui/button";
import { useAdminT } from "@/i18n/admin/client";
import type { ComponentProps, ReactNode, RefObject } from "react";
import { useSyncExternalStore } from "react";
import {
  getDefaultVisualStyle,
  getVisualStyle,
  subscribeVisualStyle,
} from "@/components/layout/visual-preview";

/** Keep the existing icon for classic; glass uses the storefront's glyph. */
export function AdminSearchGlyph({ classic }: { classic: ReactNode }) {
  return (
    <span className="admin-search-glyph inline-flex items-center">
      <span className="admin-search-glyph-classic inline-flex items-center">{classic}</span>
      <MagnifyingGlassIcon className="admin-search-glyph-glass hidden size-5" aria-hidden="true" />
    </span>
  );
}

/** Keep AntD's actual submit and clear/Enter behavior, swapping its glyph only
 * in glass mode. Ordinary classic Input.Search remains unmodified. */
export function AdminSubmitSearch(props: ComponentProps<typeof Input.Search>) {
  const glass =
    useSyncExternalStore(subscribeVisualStyle, getVisualStyle, getDefaultVisualStyle) === "glass";
  return (
    <Input.Search
      {...props}
      enterButton={
        glass ? (
          <Button
            type="default"
            disabled={props.disabled}
            loading={props.loading}
            aria-label={props["aria-label"] ?? props.placeholder}
            icon={<MagnifyingGlassIcon className="size-5" aria-hidden="true" />}
          />
        ) : (
          props.enterButton
        )
      }
    />
  );
}

/** Native GET/search forms submit the original form from the real trailing
 * button. Keeping it outside the input label avoids nested interactive labels.
 * Classic still uses its existing external text submit button. */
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
  const glass =
    useSyncExternalStore(subscribeVisualStyle, getVisualStyle, getDefaultVisualStyle) === "glass";
  return (
    <div className={`admin-search-control admin-search-native-form ${className}`}>
      <label className="contents">{children}</label>
      {glass && (
        <button
          type="submit"
          aria-label={submitLabel}
          title={submitLabel}
          aria-busy={pending || undefined}
          disabled={disabled || pending}
          className="admin-search-native-submit hidden"
        >
          {pending ? (
            <LoadingIcon aria-hidden="true" className="size-5" />
          ) : (
            <MagnifyingGlassIcon aria-hidden="true" className="size-5" />
          )}
        </button>
      )}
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
  return (
    <AdminNativeSearchField
      submitLabel={submitLabel ?? t("common.search")}
      className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-neutral-300 px-3 py-2.5 focus-within:border-[var(--color-focus)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--color-focus)]"
    >
      <MagnifyingGlassIcon className="size-5 shrink-0 text-neutral-500" aria-hidden="true" />
      <input
        ref={inputRef}
        key={query}
        name="q"
        defaultValue={query}
        maxLength={maxLength}
        autoComplete="off"
        aria-label={label}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent outline-none"
      />
    </AdminNativeSearchField>
  );
}

/** A reset clears the field, restores its focus, then lets the domain route
 * decide which other filter state must be removed or kept. */
export function AdminQueryActions({
  inputRef,
  onReset,
  submitLabel,
}: {
  inputRef: QueryInputRef;
  onReset: () => void;
  submitLabel?: string;
}) {
  const t = useAdminT();
  return (
    <>
      <FormButton
        type="submit"
        className="admin-search-external-submit w-auto rounded-lg px-5 font-semibold"
      >
        {submitLabel ?? t("common.search")}
      </FormButton>
      <FormButton
        type="button"
        outlined
        gray
        className="w-auto rounded-lg px-4"
        onClick={() => {
          const input = inputRef.current;
          if (input) {
            input.value = "";
            input.focus();
          }
          onReset();
        }}
      >
        {t("common.reset")}
      </FormButton>
    </>
  );
}
