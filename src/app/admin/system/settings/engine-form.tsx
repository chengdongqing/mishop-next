"use client";
import { Button, Segmented, Alert } from "antd";
import { useState, useTransition } from "react";
import { useAdminT } from "@/i18n/admin/client";
import type { ArtworkEngine } from "@/contexts/artwork-engine";
import { updateArtworkEngine } from "./actions";

export default function EngineForm({ initial }: { initial: ArtworkEngine }) {
  const t = useAdminT();
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<"saved" | "failed">();
  function save() {
    start(async () => {
      try {
        const res = await updateArtworkEngine(draft);
        if (!res.ok) {
          setResult("failed");
          return;
        }
        setSaved(draft);
        setResult("saved");
      } catch {
        setResult("failed");
      }
    });
  }
  return (
    <section className="rounded-2xl border border-neutral-200 bg-white">
      <header className="flex min-h-14 items-center justify-between gap-3 border-b border-neutral-100 px-5 py-2">
        <h2 className="text-sm font-semibold">{t("settings.engine")}</h2>
        {draft !== saved && (
          <Button type="primary" loading={pending} onClick={save}>
            {t("common.save")}
          </Button>
        )}
      </header>
      <div className="space-y-3 px-5 py-4">
        <Segmented<ArtworkEngine>
          aria-label={t("settings.engine")}
          options={[
            { label: "SVG", value: "svg" },
            { label: "Canvas", value: "canvas" },
          ]}
          value={draft}
          disabled={pending}
          onChange={(value) => {
            setDraft(value);
            setResult(undefined);
          }}
        />
        <p className="text-sm text-neutral-600">{t("settings.engineScope")}</p>
        {result && (
          <Alert
            showIcon
            type={result === "saved" ? "success" : "error"}
            title={t(result === "saved" ? "settings.saved" : "ops.save.unconfirmed")}
          />
        )}
      </div>
    </section>
  );
}
