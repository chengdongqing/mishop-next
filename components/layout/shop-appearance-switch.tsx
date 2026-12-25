"use client";

import { DesktopOutlined, MoonOutlined, SunOutlined } from "@ant-design/icons";
import { Radio, Switch } from "antd";
import { useThemePreference } from "@/contexts/theme-context";
import { useResolvedAdminAppearance } from "@/modules/admin/appearance/store";
import { useAdminT } from "@/i18n/admin/client";
import HeaderSettingsPopover from "./header-settings-popover";

/** Storefront disclosure only; all modes use the existing canonical preference. */
export default function ShopAppearanceSwitch() {
  const { theme: preference, setTheme, pending } = useThemePreference();
  const resolved = useResolvedAdminAppearance();
  const t = useAdminT();
  const system = preference === "system";
  const dark = resolved === "dark";
  const Icon = system ? DesktopOutlined : dark ? MoonOutlined : SunOutlined;

  return (
    <HeaderSettingsPopover
      kind="theme"
      label={t("header.theme")}
      title={system ? t("header.system") : dark ? t("header.dark") : t("header.light")}
      icon={<Icon aria-hidden="true" />}
      initialFocus='[role="switch"]'
      content={() => (
        <div className="shop-theme-controls">
          <div className="flex items-center justify-between gap-4">
            <span className="font-medium">{t("header.system")}</span>
            <Switch
              aria-label={t("header.system")}
              checked={system}
              disabled={pending}
              onChange={(checked) => setTheme(checked ? "system" : resolved)}
            />
          </div>
          {!system && (
            <Radio.Group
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
            </Radio.Group>
          )}
        </div>
      )}
    />
  );
}
