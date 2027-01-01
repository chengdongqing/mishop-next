import { readSeo } from "@/modules/storefront/seo";
import { readArtworkEngine, readStorefrontAppearance } from "@/modules/storefront/appearance";
import StorefrontAppearanceController from "@/components/layout/storefront-appearance";
import {
  StorefrontAppearanceBootstrap,
  appearanceAttribute,
} from "@/components/layout/storefront-appearance-bootstrap";
import AdminAntdProvider from "@/components/admin/antd-provider";
import AdminAntdStyleRegistry from "@/components/admin/antd-style-registry";
import "@/app/globals.css";
import "@/styles/admin-appearance.css";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { supportedLocales, localeDirection, parseLocale } from "@/i18n/locales";
import { LocalePreferenceProvider } from "@/contexts/locale-preference-context";
import { PublicRouteLocaleProvider } from "@/contexts/public-route-locale";
import { ThemeProvider } from "@/contexts/theme-context";
import { ADMIN_APPEARANCE_BOOTSTRAP } from "@/modules/admin/appearance/model";
import { rootViewport } from "@/components/layout/dynamic-root-document";
export const viewport = rootViewport;

export async function generateMetadata() {
  const settings = await readSeo();
  return {
    applicationName: settings.siteTitle || undefined,
    description: settings.metaDescription || undefined,
  };
}
// Supported locales are validated below; allow long-tail product and category ISR.
export const dynamicParams = true;

export function generateStaticParams() {
  return supportedLocales.map((locale) => ({ locale }));
}
const themeBootstrap = `(function(){var p=document.cookie.split(";").map(function(v){return v.trim()}).find(function(v){return v.indexOf("theme=")===0});var v=p?p.split("=")[1]:"system";if(v!=="light"&&v!=="dark")v="system";document.documentElement.dataset.theme=v;document.documentElement.classList.toggle("dark",v==="dark"||(v==="system"&&matchMedia("(prefers-color-scheme: dark)").matches));})()`;
export default async function LocaleRoot({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!supportedLocales.includes(raw as (typeof supportedLocales)[number])) notFound();
  const locale = parseLocale(raw);
  setRequestLocale(locale);
  const [messages, appearance, engine] = await Promise.all([
    getMessages({ locale }),
    readStorefrontAppearance(),
    readArtworkEngine(),
  ]);
  return (
    <html
      lang={locale}
      dir={localeDirection(locale)}
      data-theme="system"
      data-storefront-grayscale={appearanceAttribute(appearance)}
      suppressHydrationWarning
    >
      <head>
        <StorefrontAppearanceBootstrap appearance={appearance} />
        <script
          dangerouslySetInnerHTML={{
            __html: themeBootstrap + ";" + ADMIN_APPEARANCE_BOOTSTRAP,
          }}
        />
      </head>
      <body>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <LocalePreferenceProvider>
            <ThemeProvider>
              <AdminAntdStyleRegistry>
                <AdminAntdProvider>
                  <StorefrontAppearanceController initial={appearance} initialEngine={engine}>
                    <PublicRouteLocaleProvider locale={locale}>
                      {children}
                    </PublicRouteLocaleProvider>
                  </StorefrontAppearanceController>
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
