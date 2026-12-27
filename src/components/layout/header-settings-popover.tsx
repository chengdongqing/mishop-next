"use client";

import { ConfigProvider, Popover, theme } from "antd";
import { useLocale } from "next-intl";
import { useId, useRef, useState, type ReactNode } from "react";
import { useResolvedAdminAppearance } from "@/modules/admin/appearance/store";
import { localeDirection, parseLocale } from "@/i18n/locales";

/** Shared header disclosure. Keep the portal inside
 * its appearance and writing-direction scope. It is non-modal. */
export default function HeaderSettingsPopover({
  label,
  title = label,
  icon,
  kind,
  admin = false,
  initialFocus,
  triggerClassName = "mishop-admin-appearance-trigger",
  open: controlledOpen,
  content,
  onVisibilityChange,
}: {
  label: string;
  title?: string;
  icon: ReactNode;
  kind: "theme" | "language" | "account";
  admin?: boolean;
  initialFocus: string;
  triggerClassName?: string;
  open?: boolean;
  content: (closeAndFocus: () => void) => ReactNode;
  onVisibilityChange?: (open: boolean) => void;
}) {
  const dark = useResolvedAdminAppearance() === "dark";
  const direction = localeDirection(parseLocale(useLocale()));
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const account = kind === "account";
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  function changeOpen(value: boolean) {
    if (controlledOpen === undefined) setInternalOpen(value);
    onVisibilityChange?.(value);
  }
  function closeAndFocus() {
    changeOpen(false);
    trigger.current?.focus();
  }
  return (
    <ConfigProvider
      direction={direction}
      theme={{
        algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: {
          colorPrimary: "#be4900",
          colorText: dark ? (admin ? "#e9e9eb" : "#f1f1f1") : "#333",
          colorBgElevated: dark ? (admin ? "#24272d" : "#141414") : "#fff",
          colorBorder: dark ? (admin ? "#434851" : "#494949") : "#e0e0e0",
          borderRadius: 8,
          fontSize: 13,
        },
        components: { Popover: { titleMinWidth: 0 } },
      }}
    >
      <div
        ref={root}
        className={`mishop-admin-appearance${admin ? "" : " mishop-storefront-appearance"}${account ? " inline-flex w-fit min-w-0 max-w-full" : ""}`}
        onKeyDown={(event) => {
          if (open && event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            closeAndFocus();
          }
        }}
        onBlur={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
            changeOpen(false);
        }}
      >
        <Popover
          trigger={account ? ["hover", "click"] : "click"}
          arrow={admin ? false : undefined}
          mouseEnterDelay={account ? 0.05 : undefined}
          mouseLeaveDelay={account ? 0.2 : undefined}
          open={open}
          onOpenChange={changeOpen}
          placement={
            account
              ? direction === "rtl"
                ? "bottomLeft"
                : "bottomRight"
              : direction === "rtl"
                ? "bottomRight"
                : "bottomLeft"
          }
          // The account portal is mounted within its shrink-wrapped trigger
          // container; percentage width therefore follows the actual control.
          styles={account ? { root: { width: "100%", boxSizing: "border-box" } } : undefined}
          getPopupContainer={(node) => root.current ?? node.parentElement ?? document.body}
          destroyOnHidden
          autoAdjustOverflow
          afterOpenChange={(visible) => {
            // Hover is a pointer disclosure, not a focus transfer. Keyboard
            // and click activation still keep the existing focus behavior.
            if (visible && (!account || document.activeElement === trigger.current)) {
              root.current?.querySelector<HTMLElement>(initialFocus)?.focus();
            }
          }}
          classNames={{ root: "mishop-header-settings-popover" }}
          content={() => (
            <div id={id} role="dialog" aria-label={label}>
              {content(closeAndFocus)}
            </div>
          )}
        >
          <button
            ref={trigger}
            type="button"
            data-header-setting={kind}
            className={triggerClassName}
            aria-label={label}
            title={title}
            aria-expanded={open}
            aria-controls={id}
            aria-haspopup="dialog"
          >
            {icon}
          </button>
        </Popover>
      </div>
    </ConfigProvider>
  );
}
