"use client";

import { MoonOutlined, SunOutlined } from "@ant-design/icons";
import { SystemAppearanceIcon } from "@/components/icons";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { adminAppearanceScope } from "@/modules/admin/appearance/model";
import {
  applyAdminAppearance,
  useAdminAppearance,
  useResolvedAdminAppearance,
} from "@/modules/admin/appearance/store";
import { useThemePreference } from "@/contexts/theme-context";
import { useAdminT } from "@/i18n/admin/client";

export function AdminAppearanceController() {
  const pathname = usePathname();
  const callback = useSearchParams().get("callback");
  const resolved = useResolvedAdminAppearance();
  const scope = adminAppearanceScope(pathname, callback);
  useLayoutEffect(() => {
    applyAdminAppearance(scope);
  }, [scope, resolved]);
  return null;
}

export function AuthAppearancePicker() {
  const pathname = usePathname();
  const callback = useSearchParams().get("callback");
  return adminAppearanceScope(pathname, callback) === "login" ? (
    <AdminAppearanceSwitch />
  ) : (
    <AdminAppearanceSwitch storefront />
  );
}

export function AdminAppearanceSwitch({ storefront = false }: { storefront?: boolean } = {}) {
  const preference = useAdminAppearance();
  const { setTheme: setAdminAppearance, pending } = useThemePreference();
  const t = useAdminT();
  const resolved = useResolvedAdminAppearance();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const system = preference === "system";
  const Icon = system ? SystemAppearanceIcon : resolved === "dark" ? MoonOutlined : SunOutlined;
  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div
      ref={root}
      className={`mishop-admin-appearance${storefront ? " mishop-storefront-appearance" : ""}`}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
          setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="mishop-admin-appearance-trigger"
        aria-label={t("header.theme")}
        title={
          system
            ? t("header.systemTheme")
            : `${t("header.theme")} · ${resolved === "dark" ? t("header.dark") : t("header.light")}`
        }
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        <Icon aria-hidden="true" />
      </button>
      {open && (
        <div className="mishop-admin-appearance-panel" id={panelId}>
          <label className="mishop-admin-appearance-row">
            <span>{t("header.systemTheme")}</span>
            <input
              type="checkbox"
              role="switch"
              disabled={pending}
              aria-checked={system}
              checked={system}
              onChange={(event) => setAdminAppearance(event.target.checked ? "system" : resolved)}
            />
          </label>
          {!system && (
            <fieldset className="mishop-admin-appearance-options">
              <legend className="sr-only">{t("header.manualTheme")}</legend>
              {(["light", "dark"] as const).map((mode) => (
                <label key={mode} className="mishop-admin-appearance-option">
                  <input
                    type="radio"
                    disabled={pending}
                    name={panelId}
                    value={mode}
                    checked={preference === mode}
                    onChange={() => setAdminAppearance(mode)}
                  />
                  {mode === "light" ? (
                    <SunOutlined aria-hidden="true" />
                  ) : (
                    <MoonOutlined aria-hidden="true" />
                  )}
                  {mode === "light" ? t("header.light") : t("header.dark")}
                </label>
              ))}
            </fieldset>
          )}
        </div>
      )}
    </div>
  );
}
