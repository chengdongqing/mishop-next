"use client";

import { ConfigProvider } from "antd";
import "@ant-design/v5-patch-for-react-19";
import zhCN from "antd/locale/zh_CN";
import zhTW from "antd/locale/zh_TW";
import enUS from "antd/locale/en_US";
import arEG from "antd/locale/ar_EG";
import type { PropsWithChildren } from "react";
import { useLocale } from "next-intl";
import { localeDirection, parseLocale } from "@/i18n/locales";
import { useResolvedAdminAppearance } from "@/modules/admin/appearance/store";
import {
  operationsAdminTheme,
  darkOperationsAdminTheme,
} from "@pod/features/standalone/admin-theme";

/** Common host admin controls and native POD use the same theme, language and direction. */
export default function AdminAntdProvider({ children }: PropsWithChildren) {
  const locale = parseLocale(useLocale());
  const antdLocale =
    locale === "zh-TW" ? zhTW : locale === "en" ? enUS : locale === "ar" ? arEG : zhCN;
  const dark = useResolvedAdminAppearance() === "dark";
  return (
    <ConfigProvider
      locale={antdLocale}
      direction={localeDirection(locale)}
      theme={dark ? darkOperationsAdminTheme : operationsAdminTheme}
    >
      {children}
    </ConfigProvider>
  );
}
