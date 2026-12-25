"use client";

import Dropdown from "@/components/ui/dropdown";
import Space from "@/components/ui/space";
import { useThemePreference } from "@/contexts/theme-context";

import { Theme } from "@/types/common";
import { ComputerDesktopIcon, MoonIcon, SunIcon } from "@heroicons/react/24/outline";
import { useAdminT } from "@/i18n/admin/client";
import type { ReactNode } from "react";

export default function ThemePicker() {
  const { theme, setTheme } = useThemePreference();
  const t = useAdminT();
  const themes: ThemeOption[] = [
    {
      key: "light",
      label: (
        <Space>
          <SunIcon className={"w-5"} />
          {t("header.light")}
        </Space>
      ),
    },
    {
      key: "dark",
      label: (
        <Space>
          <MoonIcon className={"w-5"} />
          {t("header.dark")}
        </Space>
      ),
    },
    {
      key: "system",
      label: (
        <Space>
          <ComputerDesktopIcon className={"w-5"} />
          {t("header.system")}
        </Space>
      ),
    },
  ];

  const current = themes.find((item) => item.key === theme);

  function handleChange(key: Theme) {
    setTheme(key);
  }

  return (
    <div className={"group mx-2.5 text-[var(--color-text-secondary)]"}>
      <Dropdown
        label={t("header.theme")}
        menus={themes.filter((item) => item.key !== current?.key)}
        overlayStyle={{ minWidth: 65 }}
        onChange={handleChange}
      >
        <span
          className={"-mb-1 cursor-pointer font-extralight group-hover:text-[var(--color-primary)]"}
        >
          {current?.label}
        </span>
      </Dropdown>
    </div>
  );
}

interface ThemeOption {
  key: Theme;
  label: ReactNode;
}
