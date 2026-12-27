"use client";

import { MoonOutlined, SunOutlined } from "@ant-design/icons";
import { Squares2X2Icon, SparklesIcon } from "@heroicons/react/24/outline";
import { SystemAppearanceIcon } from "@/components/icons";
import { Radio, Switch } from "antd";
import SegmentedControl from "@/components/ui/segmented-control";
import { useSyncExternalStore } from "react";
import { useThemePreference } from "@/contexts/theme-context";
import { useResolvedAdminAppearance } from "@/modules/admin/appearance/store";
import { useAdminT } from "@/i18n/admin/client";
import HeaderSettingsPopover from "./header-settings-popover";
import {
  getDefaultVisualStyle,
  getVisualStyle,
  setVisualStyle,
  subscribeVisualStyle,
} from "./visual-preview";

/** Shared header theme disclosure; all modes use the existing canonical preference. */
export default function ShopAppearanceSwitch({ admin = false }: { admin?: boolean } = {}) {
  const { theme: preference, setTheme, pending } = useThemePreference();
  const resolved = useResolvedAdminAppearance();
  const style = useSyncExternalStore(subscribeVisualStyle, getVisualStyle, getDefaultVisualStyle);
  const t = useAdminT();
  const system = preference === "system";
  const dark = resolved === "dark";
  const Icon = system ? SystemAppearanceIcon : dark ? MoonOutlined : SunOutlined;

  return (
    <HeaderSettingsPopover
      admin={admin}
      kind="theme"
      label={t("header.theme")}
      title={
        system
          ? t("header.systemTheme")
          : `${t("header.theme")} · ${dark ? t("header.dark") : t("header.light")}`
      }
      icon={<Icon aria-hidden="true" />}
      initialFocus='[role="switch"]'
      content={() => (
        <div className="shop-theme-controls">
          <div className="flex items-center justify-between gap-4">
            <span className="font-medium">{t("header.systemTheme")}</span>
            <Switch
              aria-label={t("header.systemTheme")}
              checked={system}
              disabled={pending}
              onChange={(checked) => setTheme(checked ? "system" : resolved)}
            />
          </div>
          {!system && (
            <SegmentedControl
              as={Radio.Group}
              aria-label={t("header.manualTheme")}
              value={preference}
              disabled={pending}
              optionType="button"
              onChange={(event) => setTheme(event.target.value === "dark" ? "dark" : "light")}
              className="shop-theme-options"
            >
              <Radio.Button value="light">
                <SunOutlined aria-hidden="true" /> {t("header.light")}
              </Radio.Button>
              <Radio.Button value="dark">
                <MoonOutlined aria-hidden="true" /> {t("header.dark")}
              </Radio.Button>
            </SegmentedControl>
          )}
          <div className="mt-2.5 border-t border-[var(--color-border)] pt-2.5">
            <div className="font-medium">{t("header.visualStyle")}</div>
            <SegmentedControl
              as={Radio.Group}
              aria-label={t("header.visualStyle")}
              value={style}
              optionType="button"
              onChange={(event) =>
                setVisualStyle(event.target.value === "glass" ? "glass" : "classic")
              }
              className="shop-theme-options !mt-1.5"
            >
              <Radio.Button value="classic">
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <Squares2X2Icon className="size-3.5 shrink-0" aria-hidden="true" />
                  {t("header.styleClassic")}
                </span>
              </Radio.Button>
              <Radio.Button value="glass">
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <SparklesIcon className="size-3.5 shrink-0" aria-hidden="true" />
                  Liquid Glass
                </span>
              </Radio.Button>
            </SegmentedControl>
          </div>
        </div>
      )}
    />
  );
}
