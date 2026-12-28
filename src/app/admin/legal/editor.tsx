"use client";
import { Alert, Button, Input, Select, Radio } from "antd";
import SegmentedControl from "@/components/ui/segmented-control";
import { useEffect, useRef, useState, useTransition, type ComponentRef } from "react";
import AdminAntdProvider from "@/components/admin/antd-provider";
import { useAdminT } from "@/i18n/admin/client";
import LegalMarkdown from "@/modules/legal/markdown";
import type { LegalDocumentRecord, LegalKind, LegalLocale } from "@/modules/legal/defaults";
import { saveLegal } from "./actions";
const kinds = ["terms", "privacy", "help"] as const;
const languages = [
  { value: "zh-CN", label: "简体中文" },
  { value: "zh-TW", label: "繁體中文" },
  { value: "en", label: "English" },
  { value: "ar", label: "العربية" },
];
const key = (record: Pick<LegalDocumentRecord, "kind" | "locale">) =>
  record.kind + ":" + record.locale;
type ErrorKey = "invalid" | "forbidden" | "conflict" | "migration" | "failed";
function usePreviewScroll(documentId: string) {
  const editor = useRef<ComponentRef<typeof Input.TextArea>>(null);
  const preview = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const source = editor.current?.resizableTextArea?.textArea;
    const target = preview.current;
    if (!source || !target) return;
    let frame = 0;
    let following = true;
    let lastPosition = target.scrollTop;
    // Textarea soft wraps have no source-line coordinates. Map each pane's actual scroll range.
    const schedule = () => {
      if (frame || !following) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!following) return;
        const range = source.scrollHeight - source.clientHeight;
        const progress = range > 0 ? Math.min(1, Math.max(0, source.scrollTop / range)) : 0;
        target.scrollTop = progress * Math.max(0, target.scrollHeight - target.clientHeight);
        lastPosition = target.scrollTop;
      });
    };
    const follow = () => {
      following = true;
      schedule();
    };
    const browse = () => {
      if (Math.abs(target.scrollTop - lastPosition) > 1) following = false;
    };
    source.addEventListener("scroll", follow, { passive: true });
    source.addEventListener("input", schedule);
    target.addEventListener("scroll", browse, { passive: true });
    const resize = new ResizeObserver(schedule);
    resize.observe(source);
    resize.observe(target);
    if (target.firstElementChild) resize.observe(target.firstElementChild, { box: "border-box" });
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      source.removeEventListener("scroll", follow);
      source.removeEventListener("input", schedule);
      target.removeEventListener("scroll", browse);
    };
  }, [documentId]);
  return { editor, preview };
}

export default function LegalEditor({
  loading = false,
  initial,
  available,
}: {
  loading?: boolean;
  initial: LegalDocumentRecord[];
  available: boolean;
}) {
  const t = useAdminT();
  const [records, setRecords] = useState(initial);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [kind, setKind] = useState<LegalKind>("terms");
  const [locale, setLocale] = useState<LegalLocale>("zh-CN");
  const [status, setStatus] = useState<Record<string, ErrorKey | "saved">>({});
  const [pending, start] = useTransition();
  const record = records.find((r) => r.kind === kind && r.locale === locale);
  const id = key({ kind, locale }),
    markdown = drafts[id] ?? record?.markdown ?? "",
    dirty = !!record && markdown !== record.markdown;
  const message = status[id];
  const { editor, preview } = usePreviewScroll(record ? id : "");
  const save = () =>
    start(async () => {
      if (!record || loading || !available) return;
      const target = id;
      try {
        const result = await saveLegal({
          kind,
          locale,
          markdown,
          expectedRevision: record.revision,
        });
        if (result.ok) {
          setRecords((previous) => previous.map((r) => (key(r) === target ? result.record : r)));
          setDrafts((previous) => {
            const copy = { ...previous };
            delete copy[target];
            return copy;
          });
          setStatus((previous) => ({ ...previous, [target]: "saved" }));
        } else setStatus((previous) => ({ ...previous, [target]: result.reason }));
      } catch {
        setStatus((previous) => ({ ...previous, [target]: "failed" }));
      }
    });
  return (
    <AdminAntdProvider>
      <div
        aria-busy={loading || undefined}
        className="rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4"
      >
        {!loading && !available && (
          <Alert type="warning" showIcon message={t("legal.migration")} className="mb-4" />
        )}
        <div className="mb-4 overflow-x-auto">
          <SegmentedControl
            as={Radio.Group}
            aria-label={t("legal.title")}
            disabled={loading}
            className="max-w-none!"
            optionType="button"
            value={kind}
            onChange={(event) => setKind(event.target.value)}
            options={kinds.map((k) => ({ value: k, label: t(`legal.${k}`) }))}
          />
        </div>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <label className="text-sm">{t("legal.language")}</label>
          <Select<LegalLocale>
            aria-label={t("legal.language")}
            disabled={loading}
            value={locale}
            onChange={setLocale}
            options={languages}
            style={{ minWidth: 145 }}
          />
          <span className="text-xs text-[var(--admin-muted)]">
            {!record
              ? t("common.loading")
              : record.revision === 0
                ? t("legal.default")
                : t("legal.version", { version: record.revision })}
          </span>
          {dirty && (
            <span className="text-xs text-[var(--admin-accent)]">{t("legal.unsaved")}</span>
          )}
          <a
            href={`/legal/${kind}?lang=${locale}`}
            target="_blank"
            rel="noopener noreferrer"
            className="ms-auto text-sm text-[var(--admin-accent)] hover:underline"
          >
            {t("legal.viewPublic")}
          </a>
          <Button
            type="primary"
            disabled={!available || !dirty || pending || message === "conflict"}
            loading={pending}
            onClick={save}
          >
            {t("legal.save")}
          </Button>
        </div>
        {message && (
          <Alert
            className="mb-3"
            showIcon
            type={message === "saved" ? "success" : "error"}
            message={t(`legal.${message}`)}
          />
        )}
        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          <section className="min-w-0 flex flex-col">
            <h2 className="mb-2 font-medium">{t("legal.editor")}</h2>
            <Input.TextArea
              ref={editor}
              aria-label={t("legal.editor")}
              rows={26}
              value={markdown}
              maxLength={100000}
              disabled={pending || !record}
              dir={locale === "ar" ? "rtl" : "ltr"}
              onChange={(event) => {
                setDrafts((previous) => ({ ...previous, [id]: event.target.value }));
                if (message !== "conflict")
                  setStatus((previous) => {
                    const next = { ...previous };
                    delete next[id];
                    return next;
                  });
              }}
              className="!font-mono !text-sm !h-[650px] !resize-none"
            />
            <p className="mt-2 text-xs text-[var(--admin-muted)]">{t("legal.syntax")}</p>
          </section>
          <section className="min-w-0">
            <h2 className="mb-2 font-medium">{t("legal.preview")}</h2>
            <div
              ref={preview}
              // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard users scroll this pane independently.
              tabIndex={0}
              role="region"
              aria-label={t("legal.preview")}
              className="h-[650px] overflow-y-auto [overflow-anchor:none] rounded-md border border-[var(--admin-border)]"
            >
              {record ? (
                <LegalMarkdown record={{ ...record, markdown }} />
              ) : (
                <div className="h-[590px] bg-neutral-100 motion-safe:animate-pulse" />
              )}
            </div>
          </section>
        </div>
      </div>
    </AdminAntdProvider>
  );
}
