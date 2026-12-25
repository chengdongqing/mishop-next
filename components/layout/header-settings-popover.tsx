"use client";

import { ConfigProvider, Popover, theme } from "antd";
import { useLocale } from "next-intl";
import { useId, useRef, useState, type ReactNode } from "react";
import { useResolvedAdminAppearance } from "@/modules/admin/appearance/store";
import { localeDirection, parseLocale } from "@/i18n/locales";

/** Shared icon-only, click-triggered header disclosure. Keep the portal inside
 * its appearance and writing-direction scope. It is non-modal. */
export default function HeaderSettingsPopover({
  label,
  title = label,
  icon,
  kind,
  admin = false,
  initialFocus,
  content,
  onVisibilityChange,
}: {
  label: string;
  title?: string;
  icon: ReactNode;
  kind: "theme" | "language";
  admin?: boolean;
  initialFocus: string;
  content: (closeAndFocus: () => void) => ReactNode;
  onVisibilityChange?: (open: boolean) => void;
}) {
  const dark = useResolvedAdminAppearance() === "dark";
  const direction = localeDirection(parseLocale(useLocale()));
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  function changeOpen(value: boolean) {
    setOpen(value);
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
        className={`mishop-admin-appearance${admin ? "" : " mishop-storefront-appearance"}`}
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
          trigger="click"
          open={open}
          onOpenChange={changeOpen}
          placement={direction === "rtl" ? "bottomRight" : "bottomLeft"}
          getPopupContainer={(node) => root.current ?? node.parentElement ?? document.body}
          destroyOnHidden
          autoAdjustOverflow
          afterOpenChange={(visible) => {
            if (visible) root.current?.querySelector<HTMLElement>(initialFocus)?.focus();
          }}
          classNames={{ root: "mishop-header-settings-popover" }}
          content={
            <div id={id} role="dialog" aria-label={label}>
              {content(closeAndFocus)}
            </div>
          }
        >
          <button
            ref={trigger}
            type="button"
            data-header-setting={kind}
            className="mishop-admin-appearance-trigger"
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
