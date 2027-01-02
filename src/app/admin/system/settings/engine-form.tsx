"use client";
import { Button, Radio, Alert } from "antd";
import SegmentedControl from "@/components/ui/segmented-control";
import { useState, useTransition } from "react";
import { useAdminT } from "@/i18n/admin/client";
import { useSettingsFeedback } from "./use-settings-feedback";
import type { ArtworkEngine } from "@/contexts/artwork-engine";
import { announceArtworkEngine } from "@/contexts/artwork-engine";
import { updateArtworkEngine } from "./actions";

export default function EngineForm({ initial }: { initial: ArtworkEngine }) {
  const t = useAdminT();
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [pending, start] = useTransition();
  const [result, setResult] = useSettingsFeedback<"saved" | "failed">();
  function save() {
    start(async () => {
      try {
        const res = await updateArtworkEngine(draft);
        if (!res.ok) {
          setResult("failed");
          return;
        }
        setSaved(draft);
        announceArtworkEngine(draft);
        setResult("saved");
      } catch {
        setResult("failed");
      }
    });
  }
  return (
    <section className="rounded-2xl border border-neutral-200 bg-white">
      <header className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-neutral-100 px-5 py-2">
        <h2 className="text-sm font-semibold">{t("settings.engine")}</h2>
        {draft !== saved && (
          <Button type="primary" loading={pending} onClick={save}>
            {t("common.save")}
          </Button>
        )}
      </header>
      <div className="flex flex-col gap-3 px-5 py-4">
        <SegmentedControl
          as={Radio.Group}
          optionType="button"
          buttonStyle="solid"
          className="[--segment-item-height:32px] [&>.ant-radio-button-wrapper]:w-22! [&>.ant-radio-button-wrapper]:px-3!"
          aria-label={t("settings.engine")}
          options={[
            { label: "Canvas", value: "canvas" },
            { label: "SVG", value: "svg" },
          ]}
          value={draft}
          disabled={pending}
          onChange={(event) => {
            setDraft(event.target.value as ArtworkEngine);
            setResult(null);
          }}
        />
        <p className="text-sm text-neutral-600">{t("settings.engineScope")}</p>
        {result && (
          <Alert
            showIcon
            type={result === "saved" ? "success" : "error"}
            closable={{ onClose: () => setResult(null) }}
            title={t(result === "saved" ? "settings.saved" : "ops.save.unconfirmed")}
          />
        )}
      </div>
    </section>
  );
}
