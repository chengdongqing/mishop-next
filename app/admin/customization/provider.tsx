"use client";

import { App as AntdApp, ConfigProvider } from "antd";
import zhCN from "antd/locale/zh_CN";
import zhTW from "antd/locale/zh_TW";
import enUS from "antd/locale/en_US";
import arEG from "antd/locale/ar_EG";
import { useLocale } from "next-intl";
import { parseLocale, localeDirection } from "@/i18n/locales";
import "dayjs/locale/zh-tw";
import "dayjs/locale/ar";
import "dayjs/locale/zh-cn";
import "@ant-design/v5-patch-for-react-19";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useResolvedAdminAppearance } from "@/modules/admin/appearance/store";
import { AdminSessionProvider } from "@pod/contexts/admin-session";
import {
  artworkEditorTheme,
  darkArtworkEditorTheme,
  operationsAdminTheme,
  darkOperationsAdminTheme,
} from "@pod/features/standalone/admin-theme";
import { TeeinblueJobsProvider } from "@pod/features/standalone/imports/teeinblue-jobs";
import { NotificationBridge } from "@pod/utils/notification";

dayjs.locale("zh-cn");
dayjs.extend(relativeTime);

const editorSession = {
  authenticated: true,
  configured: true,
  scope: "admin" as const,
  readOnly: false,
};
const readerSession = {
  authenticated: true,
  configured: true,
  scope: "design" as const,
  readOnly: true,
};

export default function NativeCustomizationProvider({
  children,
  canEdit,
}: {
  children: ReactNode;
  canEdit: boolean;
}) {
  const pathname = usePathname();
  const locale = parseLocale(useLocale());
  const antdLocale =
    locale === "zh-TW" ? zhTW : locale === "en" ? enUS : locale === "ar" ? arEG : zhCN;
  const direction = localeDirection(locale);
  useEffect(() => {
    dayjs.locale(
      locale === "zh-CN" ? "zh-cn" : locale === "zh-TW" ? "zh-tw" : locale === "ar" ? "ar" : "en",
    );
  }, [locale]);
  const editor = /^\/admin\/customization\/artworks\/[^/]+(?:\/|$)/.test(pathname);
  const dark = useResolvedAdminAppearance() === "dark";
  const theme = editor
    ? dark
      ? darkArtworkEditorTheme
      : artworkEditorTheme
    : dark
      ? darkOperationsAdminTheme
      : operationsAdminTheme;
  useEffect(() => {
    document.documentElement.dataset.mishopCustomization = "true";
    return () => {
      delete document.documentElement.dataset.mishopCustomization;
    };
  }, []);
  return (
    <AdminSessionProvider session={canEdit ? editorSession : readerSession}>
      <ConfigProvider locale={antdLocale} direction={direction} theme={theme}>
        <AntdApp className="pod-native">
          <NotificationBridge />
          <TeeinblueJobsProvider enabled={canEdit}>
            <div id="modal-root" />
            {children}
          </TeeinblueJobsProvider>
        </AntdApp>
      </ConfigProvider>
    </AdminSessionProvider>
  );
}
