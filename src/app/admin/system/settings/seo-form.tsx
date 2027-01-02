"use client";
import { useState, useTransition } from "react";
import { Input, Button, Alert, Select } from "antd";
import AdminAntdProvider from "@/components/admin/antd-provider";
import { useAdminT } from "@/i18n/admin/client";
import { useSettingsFeedback } from "./use-settings-feedback";
import { seoScope, seoLimits, type SeoSettings } from "@/modules/storefront/seo-model";
import { updateSeo, loadPageSeo } from "./actions";

export default function SeoForm({ initial }: { initial: SeoSettings }) {
  const t = useAdminT();
  const [draft, setDraft] = useState(initial),
    [saved, setSaved] = useState(initial);
  const [scope, setScope] = useState("global");
  const [kind, setKind] = useState("product"),
    [id, setId] = useState("");
  const [pending, start] = useTransition();
  const [status, setStatus] = useSettingsFeedback<"saved" | "failed" | "missing">();
  const fields = Object.keys(seoLimits) as (keyof SeoSettings)[];
  const dirty = fields.some((k) => draft[k] !== saved[k]);
  function load(target: string) {
    start(async () => {
      try {
        const result = await loadPageSeo(target);
        if (!result.ok) {
          setStatus(result.error === "missing" ? "missing" : "failed");
          return;
        }
        setScope(target);
        setSaved(result.data);
        setDraft(result.data);
        setStatus(null);
      } catch {
        setStatus("failed");
      }
    });
  }
  function save() {
    start(async () => {
      try {
        const result = await updateSeo(draft, scope);
        if (!result.ok) {
          setStatus(result.error === "missing" ? "missing" : "failed");
          return;
        }
        setDraft(result.data);
        setSaved(result.data);
        setStatus("saved");
      } catch {
        setStatus("failed");
      }
    });
  }
  return (
    <AdminAntdProvider>
      <section className="rounded-2xl border border-neutral-200 bg-white">
        <header className="flex min-h-14 items-center justify-between gap-3 border-b border-neutral-100 px-5 py-2">
          <h2 className="text-sm font-semibold">{t("settings.seo")}</h2>
          {dirty && (
            <Button type="primary" loading={pending} onClick={save}>
              {t("common.save")}
            </Button>
          )}
        </header>
        <div className="space-y-4 px-5 py-4">
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={dirty || pending || scope === "global"}
              onClick={() => load("global")}
            >
              {t("settings.global")}
            </Button>
            <Select
              disabled={dirty || pending}
              value={kind}
              onChange={setKind}
              options={["product", "category"].map((value) => ({
                value,
                label: t(value === "product" ? "settings.product" : "settings.category"),
              }))}
            />
            <Input
              className="max-w-36"
              disabled={dirty || pending}
              placeholder="ID"
              value={id}
              onChange={(e) => setId(e.target.value)}
            />
            <Button
              disabled={dirty || pending || !seoScope(kind + ":" + id)}
              onClick={() => load(kind + ":" + id)}
            >
              {t("settings.load")}
            </Button>
          </div>
          <strong>
            {scope === "global"
              ? t("settings.global")
              : t(scope.startsWith("product:") ? "settings.product" : "settings.category") +
                " #" +
                scope.split(":")[1]}
          </strong>
          <p className="text-sm">
            {t(scope === "global" ? "settings.seoHelp" : "settings.pageHelp")}
          </p>
          {fields
            .filter((k) => scope === "global" || k !== "siteTitle")
            .map((key) => {
              const props = {
                id: "seo-" + key,
                disabled: pending,
                showCount: true,
                maxLength: seoLimits[key],
                value: draft[key],
                onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
                  setDraft({ ...draft, [key]: e.target.value });
                  setStatus(null);
                },
              };
              return (
                <div key={key} className="grid gap-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
                  <label className="pt-2 text-sm font-medium" htmlFor={props.id}>
                    {scope === "global"
                      ? t(`settings.${key}`)
                      : t(key === "metaTitle" ? "settings.pageTitle" : "settings.pageDescription")}
                  </label>
                  {key === "metaDescription" ? (
                    <Input.TextArea rows={3} {...props} />
                  ) : (
                    <Input {...props} />
                  )}
                </div>
              );
            })}
          {status && (
            <Alert
              showIcon
              type={status === "saved" ? "success" : "error"}
              closable={{ onClose: () => setStatus(null) }}
              title={t(
                status === "saved"
                  ? "settings.saved"
                  : status === "missing"
                    ? "settings.missing"
                    : "ops.save.unconfirmed",
              )}
            />
          )}
        </div>
      </section>
    </AdminAntdProvider>
  );
}
