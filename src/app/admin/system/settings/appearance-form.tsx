"use client";
import { useEffect, useState, useTransition } from "react";
import { Button, DatePicker, Radio, Alert } from "antd";
import dayjs from "dayjs";
import { useLocale } from "next-intl";
import { parseLocale } from "@/i18n/locales";
import { adminCalendarLanguages } from "@/components/admin/calendar-locale";
import SegmentedControl from "@/components/ui/segmented-control";
import AdminAntdProvider from "@/components/admin/antd-provider";
import { useAdminT } from "@/i18n/admin/client";
import { useSettingsFeedback } from "./use-settings-feedback";
import {
  parseAppearance,
  effectiveAppearance,
  sameAppearance,
  type StorefrontAppearance,
  type AppearanceMode,
} from "@/modules/storefront/appearance-model";
import { updateStorefrontAppearance } from "./actions";

export default function AppearanceForm({ initial }: { initial: StorefrontAppearance }) {
  const t = useAdminT();
  const language = adminCalendarLanguages[parseLocale(useLocale())];
  const date = (value: number) => dayjs(value).locale(language.dayjs);
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [result, setResult] = useSettingsFeedback<"saved" | "invalid" | "failed">();
  const [pending, startTransition] = useTransition();
  const dirty = !sameAppearance(draft, saved);
  useEffect(() => {
    if (saved.mode !== "scheduled" || saved.endsAt === null) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function check() {
      if (timer) clearTimeout(timer);
      const effective = effectiveAppearance(saved, Date.now());
      if (effective !== saved) {
        setSaved(effective);
        // Keep any independent unsaved edit. Only normalize the original
        // expired selection so automatic expiry never appears as an edit.
        setDraft((current) => (sameAppearance(current, saved) ? effective : current));
      } else {
        timer = setTimeout(check, Math.min(saved.endsAt! - Date.now() + 10, 2147483647));
      }
    }
    check();
    document.addEventListener("visibilitychange", check);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [saved]);
  function save() {
    setResult(null);
    const parsed = parseAppearance(draft);
    if (
      !parsed ||
      (parsed.mode === "scheduled" &&
        (parsed.startsAt! < dayjs().startOf("day").valueOf() || parsed.endsAt! <= Date.now()))
    ) {
      setResult("invalid");
      return;
    }
    startTransition(async () => {
      try {
        const response = await updateStorefrontAppearance(parsed);
        if (!response.ok) {
          setResult("invalid");
          return;
        }
        setSaved(response.data);
        setDraft(response.data);
        setResult("saved");
      } catch {
        setResult("failed");
      }
    });
  }
  return (
    <AdminAntdProvider>
      <section className="rounded-2xl border border-neutral-200 bg-white">
        <header className="flex min-h-14 items-center justify-between gap-3 border-b border-neutral-100 px-5 py-2">
          <h2 className="text-sm font-semibold">{t("settings.appearance")}</h2>
          {dirty && (
            <Button type="primary" loading={pending} disabled={pending} onClick={save}>
              {t("common.save")}
            </Button>
          )}
        </header>
        <div className="grid items-start gap-3 px-5 py-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
          <h3 className="pt-2 text-sm font-medium">{t("settings.grayscale")}</h3>
          <div className="min-w-0 space-y-3">
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              <SegmentedControl
                className="shrink-0"
                as={Radio.Group}
                optionType="button"
                buttonStyle="solid"
                aria-label={t("settings.grayscale")}
                value={draft.mode}
                disabled={pending}
                onChange={(event) => {
                  setDraft((previous) => ({
                    ...previous,
                    mode: event.target.value as AppearanceMode,
                  }));
                  setResult(null);
                }}
                options={[
                  { value: "off", label: t("settings.normal") },
                  { value: "on", label: t("settings.now") },
                  { value: "scheduled", label: t("settings.scheduled") },
                ]}
              />
              {draft.mode === "scheduled" && (
                <DatePicker.RangePicker
                  locale={language.picker}
                  disabledDate={(day) => day.isBefore(dayjs().startOf("day"), "day")}
                  format={language.dateTime}
                  aria-label={t("settings.period")}
                  showTime={{ format: "HH:mm" }}
                  className="w-[368px] max-w-full min-w-0"
                  disabled={pending}
                  defaultPickerValue={[
                    dayjs().locale(language.dayjs),
                    dayjs().locale(language.dayjs),
                  ]}
                  value={[
                    draft.startsAt === null ? null : date(draft.startsAt),
                    draft.endsAt === null ? null : date(draft.endsAt),
                  ]}
                  onChange={(dates) => {
                    setDraft((previous) => ({
                      ...previous,
                      startsAt: dates?.[0]?.valueOf() ?? null,
                      endsAt: dates?.[1]?.valueOf() ?? null,
                    }));
                    setResult(null);
                  }}
                />
              )}
            </div>
            {result && (
              <Alert
                showIcon
                type={result === "saved" ? "success" : "error"}
                closable={{ onClose: () => setResult(null) }}
                title={t(
                  result === "saved"
                    ? "settings.saved"
                    : result === "invalid"
                      ? "settings.invalid"
                      : "ops.save.unconfirmed",
                )}
              />
            )}
          </div>
        </div>
      </section>
    </AdminAntdProvider>
  );
}
