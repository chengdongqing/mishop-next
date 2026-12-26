"use client";

import { LoadingIcon } from "@/components/icons/loading-icon";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { Button, Input } from "antd";
import type { ComponentProps, ReactNode } from "react";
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
