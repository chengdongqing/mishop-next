import { readStorefrontAppearance } from "@/modules/storefront/appearance";
import StorefrontAppearanceController from "./storefront-appearance";
import {
  StorefrontAppearanceBootstrap,
  appearanceAttribute,
} from "./storefront-appearance-bootstrap";
import AdminAntdProvider from "@/components/admin/antd-provider";
import AdminAntdStyleRegistry from "@/components/admin/antd-style-registry";
import { LocalePreferenceProvider } from "@/contexts/locale-preference-context";
import { getUserLocalePreference } from "@/services/locale";
import { ThemeProvider } from "@/contexts/theme-context";
import { getUserTheme } from "@/services/theme";
import type { Metadata, Viewport } from "next";
import "@/app/globals.css";
import "@/styles/admin-appearance.css";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { PropsWithChildren, Suspense } from "react";
import { ADMIN_APPEARANCE_BOOTSTRAP } from "@/modules/admin/appearance/model";
import { AdminAppearanceController } from "@/components/layout/admin-appearance";
import { headers } from "next/headers";
import { supportedLocales, parseLocale } from "@/i18n/locales";
import { PublicRouteLocaleProvider } from "@/contexts/public-route-locale";
import { getLangDir } from "rtl-detect";

export const rootMetadata: Metadata = {
  title: "小米商城 - Xiaomi 15、REDMI K80、MIX Fold 4，小米电视官方网站",
  description:
    "小米官网直营小米公司旗下所有产品，包括Xiaomi手机系列Xiaomi 14、MIX、Redmi 红米系列、Redmi Note 13、K70、电视、笔记本、米家智能家居等，同时提供小米官方服务及售后支持.",
  keywords: ["Xiaomi", "redmi", "Xiaomi14", "Redmi Note 13", "Xiaomi MIX Alpha", "小米商城"],
};

export const rootViewport: Viewport = {
  width: 1226,
};

export default async function DynamicRootDocument({
  children,
  storefront = false,
}: PropsWithChildren<{ storefront?: boolean }>) {
  const [locale, theme, preference, appearance] = await Promise.all([
    getLocale(),
    getUserTheme(),
    getUserLocalePreference(),
    storefront ? readStorefrontAppearance() : undefined,
  ]);
  const dir = getLangDir(locale);
  const explicit = (await headers()).get("x-mishop-shop-locale");
  const publicLocale =
    explicit && supportedLocales.includes(explicit as (typeof supportedLocales)[number])
      ? parseLocale(explicit)
      : undefined;

  return (
    <html
      dir={dir}
      lang={locale}
      data-theme={theme}
      data-storefront-grayscale={appearance ? appearanceAttribute(appearance) : undefined}
      suppressHydrationWarning
    >
      <body>
        {appearance && <StorefrontAppearanceBootstrap appearance={appearance} />}
        <script
          dangerouslySetInnerHTML={{
            __html: ADMIN_APPEARANCE_BOOTSTRAP,
          }}
        />
        <NextIntlClientProvider>
          <LocalePreferenceProvider preference={preference}>
            <ThemeProvider theme={theme}>
              <Suspense fallback={null}>
                <AdminAppearanceController />
              </Suspense>
              <AdminAntdStyleRegistry>
                <AdminAntdProvider>
                  <PublicRouteLocaleProvider locale={publicLocale}>
                    {appearance ? (
                      <StorefrontAppearanceController initial={appearance}>
                        {children}
                      </StorefrontAppearanceController>
                    ) : (
                      children
                    )}
                  </PublicRouteLocaleProvider>
                </AdminAntdProvider>
              </AdminAntdStyleRegistry>
            </ThemeProvider>
          </LocalePreferenceProvider>
        </NextIntlClientProvider>
        <div id="popup" />
        <div id="toast" />
      </body>
    </html>
  );
}
