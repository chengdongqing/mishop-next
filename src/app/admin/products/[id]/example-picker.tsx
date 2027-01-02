"use client";
import { useEffect, useRef, useState } from "react";
import { Modal, Spin, Alert } from "antd";
import { useAdminT } from "@/i18n/admin/client";
import {
  buildDynamicPreview,
  dynamicPreviewDocument,
  type DynamicCompilerAssets,
} from "@/modules/admin/dynamic-page/preview";
import DynamicPreviewViewport from "./dynamic-preview-viewport";

const examples = [
  { id: "watch", name: "MERIDIAN / 01", label: "catalog.exampleWatch", tint: "#25695e" },
  { id: "speaker", name: "PULSE / 01", label: "catalog.exampleSpeaker", tint: "#e54d22" },
  { id: "fragrance", name: "Folio / 03", label: "catalog.exampleFragrance", tint: "#998136" },
  { id: "material", name: "MATERIAL LAB", label: "catalog.exampleMaterial", tint: "#7189ac" },
  { id: "wrap", name: "SURFACE LAB", label: "catalog.exampleWrap", tint: "#467f75" },
  { id: "vehicle", name: "DRIVE LAB", label: "catalog.exampleVehicle", tint: "#b56e40" },
] as const;

function ExamplePreview({
  assets,
  source,
  name,
}: {
  assets: DynamicCompilerAssets;
  source: string;
  name: string;
}) {
  const t = useAdminT();
  const frame = useRef<HTMLIFrameElement>(null);
  const [doc, setDoc] = useState<string>();
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void buildDynamicPreview(
      assets,
      { source, name, format: "tsx", customCss: "", tailwind: true },
      signal,
    )
      .then((build) => {
        if (!signal.aborted) setDoc(dynamicPreviewDocument(assets.runtime, build, "tsx"));
      })
      .catch(() => {
        if (!signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [assets, source, name]);
  useEffect(() => {
    if (ready && doc)
      frame.current?.contentWindow?.postMessage(
        { type: "mishop-dynamic-preview", document: doc },
        "*",
      );
  }, [doc, ready]);
  return (
    <div className="relative flex h-[min(42vh,430px)] min-h-48 overflow-hidden rounded-xl border border-neutral-200">
      {error ? (
        <Alert type="error" title={t("catalog.dynamicBuildError")} />
      ) : (
        <>
          <DynamicPreviewViewport
            mobile={false}
            frame={frame}
            title={name}
            onLoad={() => setReady(true)}
          />
          {!ready || !doc ? (
            <div className="absolute inset-0 grid place-items-center bg-white">
              <Spin />
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
export default function ExamplePicker({
  assets,
  onCancel,
  onImport,
}: {
  assets: DynamicCompilerAssets;
  onCancel: () => void;
  onImport: (name: string, source: string) => void;
}) {
  const t = useAdminT();
  const [choice, choose] = useState<(typeof examples)[number]>(examples[0]);
  const source = assets.samples[choice.id];
  return (
    <Modal
      open
      centered
      width={880}
      title={t("catalog.dynamicTemplateExample")}
      onCancel={onCancel}
      okText={t("catalog.dynamicImport") + " · " + choice.name}
      cancelText={t("common.cancel")}
      onOk={() => onImport(choice.name, source)}
      styles={{ body: { maxHeight: "71dvh", overflowY: "auto" } }}
    >
      <div className="grid gap-2 pb-4 sm:grid-cols-3">
        {examples.map((item) => (
          <button
            type="button"
            key={item.id}
            aria-pressed={choice === item}
            onClick={() => choose(item)}
            className="cursor-pointer rounded-xl border p-3 text-start transition-colors hover:bg-neutral-500/5 focus-visible:outline-2"
            style={{
              borderColor: choice === item ? item.tint : "var(--admin-border,#ddd)",
              boxShadow: choice === item ? "inset 0 0 0 1px " + item.tint : "none",
            }}
          >
            <strong className="flex items-center gap-2">
              <span className="size-3 rounded-full" style={{ background: item.tint }} />
              {item.name}
            </strong>
            <span className="mt-1 block text-xs opacity-75">{t(item.label)}</span>
          </button>
        ))}
      </div>
      <ExamplePreview key={choice.id} assets={assets} source={source} name={choice.name} />
    </Modal>
  );
}
