"use client";
import { useShopT } from "@/i18n/shop/client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useUserInfo } from "@/contexts/user-info-context";
import { updateAnalyticsPreference } from "./analytics-action";
import Button from "@/components/ui/button";
export default function AnalyticsPreference() {
  const t = useShopT();
  const user = useUserInfo();
  const router = useRouter();
  const [confirmed, setConfirmed] = useState<boolean | null>(null);
  const [pending, startTransition] = useTransition(),
    [error, setError] = useState("");
  const enabled = confirmed ?? user?.analyticsOptIn === true;
  return (
    <section className="mx-10 my-5 rounded-xl border border-neutral-200 p-5">
      <h3 className="font-semibold">{t("shopHome.analytics")}</h3>
      <p className="my-3 text-sm text-neutral-600">{t("shopHome.analyticsDescription")}</p>
      <p className="mb-3 text-sm">
        {t("shopHome.analyticsStatus", {
          status: enabled ? t("shopHome.consented") : t("shopHome.notConsented"),
        })}
      </p>
      <Button
        type="button"
        size="small"
        outlined={enabled}
        className="w-auto px-4"
        loading={pending}
        onClick={() =>
          startTransition(async () => {
            setError("");
            try {
              const next = !enabled;
              if (!(await updateAnalyticsPreference(next))) setError(t("shopHome.settingsFailed"));
              else {
                setConfirmed(next);
                router.refresh();
              }
            } catch {
              setError(t("shopHome.settingsFailed"));
            }
          })
        }
      >
        {enabled ? t("shopHome.disableClear") : t("shopHome.acceptEnable")}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </section>
  );
}
