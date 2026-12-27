"use client";
import "@ant-design/v5-patch-for-react-19";
import { ConfigProvider, Switch, theme } from "antd";
import { useLocale } from "next-intl";
import { useShopT } from "@/i18n/shop/client";
import { localeDirection, parseLocale } from "@/i18n/locales";
import { useResolvedAdminAppearance } from "@/modules/admin/appearance/store";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useUserInfo } from "@/contexts/user-info-context";
import { updateAnalyticsPreference } from "./analytics-action";

export default function AnalyticsPreference() {
  const t = useShopT();
  const user = useUserInfo();
  const router = useRouter();
  const [confirmed, setConfirmed] = useState<boolean | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const dark = useResolvedAdminAppearance() === "dark";
  const direction = localeDirection(parseLocale(useLocale()));
  const enabled = confirmed ?? user?.analyticsOptIn === true;
  return (
    <ConfigProvider
      direction={direction}
      theme={{
        algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: { colorPrimary: "#be4900" },
      }}
    >
      <section className="mx-10 my-5 rounded-xl border border-[var(--color-border)] p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 id="experience-program-title" className="font-semibold">
              {t("shopHome.analytics")}
            </h3>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]" aria-live="polite">
              {t(enabled ? "shopHome.consented" : "shopHome.notConsented")}
            </p>
          </div>
          <Switch
            aria-labelledby="experience-program-title"
            aria-describedby="experience-program-description"
            checked={enabled}
            loading={pending}
            disabled={pending || !user}
            onChange={(next) =>
              startTransition(async () => {
                setError("");
                try {
                  if (!(await updateAnalyticsPreference(next))) {
                    setError(t("shopHome.settingsFailed"));
                    return;
                  }
                  setConfirmed(next);
                  router.refresh();
                } catch {
                  setError(t("shopHome.settingsFailed"));
                }
              })
            }
          />
        </div>
        <p
          id="experience-program-description"
          className="mt-3 text-sm leading-relaxed text-[var(--color-text-secondary)]"
        >
          {t("shopHome.analyticsDescription")}
        </p>
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-600">
            {error}
          </p>
        )}
      </section>
    </ConfigProvider>
  );
}
