"use client";
import { useEffect, useEffectEvent } from "react";
import { Button, Tooltip, App } from "antd";
import { CodeBracketIcon, PlusIcon, DocumentDuplicateIcon } from "@heroicons/react/24/outline";
import type { DynamicPageSummary } from "@/modules/admin/dynamic-page/contracts";
import { useAdminT } from "@/i18n/admin/client";
import { parseDynamicPageId } from "@/modules/products/presentation";
import AdminSelect from "@/components/admin/admin-select";
import AdminAntdProvider from "@/components/admin/antd-provider";
import { useDynamicPageLibrary } from "./use-dynamic-page-library";
export default function DynamicPageDrafts(props: {
  productId: number;
  productDirty?: boolean;
  onPages?: (items: DynamicPageSummary[]) => void;
  onPublishedSelect?: (id: number) => void;
}) {
  return (
    <AdminAntdProvider>
      <App>
        <Selector {...props} />
      </App>
    </AdminAntdProvider>
  );
}
function Selector({
  productId,
  productDirty = false,
  onPages,
  onPublishedSelect,
}: {
  productId: number;
  productDirty?: boolean;
  onPages?: (items: DynamicPageSummary[]) => void;
  onPublishedSelect?: (id: number) => void;
}) {
  const t = useAdminT();

  const { modal } = App.useApp();
  const { library, mode, available, busy, error, select } = useDynamicPageLibrary(productId);
  const reportPages = useEffectEvent(() => onPages?.(library.items));
  useEffect(() => {
    reportPages();
  }, [library.items]);
  const selected = library.items.find((item) => item.id === library.selected);
  function open(kind: "edit" | "new" | "copy") {
    const query = new URLSearchParams({ product: String(productId) });
    if (kind === "copy" && selected) query.set("copy", String(selected.id));
    const target =
      (kind === "edit" && selected
        ? "/admin/products/dynamic-details/" + encodeURIComponent(selected.id)
        : "/admin/products/dynamic-details/new") +
      "?" +
      query.toString();
    if (productDirty) {
      modal.confirm({
        title: t("catalog.dynamicLeaveProduct"),
        content: t("catalog.dynamicLeaveProductDetail"),
        okText: t("catalog.dynamicContinue"),
        cancelText: t("catalog.dynamicKeepEditing"),
        onOk: () => window.location.assign(target),
      });
    } else window.location.assign(target);
  }
  return (
    <div
      className="mb-6 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4"
      data-dynamic-page-drafts=""
      data-dynamic-storage={mode}
    >
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-[180px] flex-1">
          <span className="block text-sm font-medium">{t("catalog.dynamicDraft")}</span>
          <AdminSelect
            className="mt-1.5 w-full"
            label={t("catalog.dynamicDraft")}
            value={library.selected === null ? "" : String(library.selected)}
            disabled={!available || busy}
            loading={mode === "loading"}
            allowClear
            placeholder={t("catalog.dynamicNoDraft")}
            options={library.items.map((item) => ({ value: String(item.id), label: item.name }))}
            onChange={async (value) => {
              const id = parseDynamicPageId(value) ?? null;
              await select(id);
              if (id && library.items.find((item) => item.id === id)?.published)
                onPublishedSelect?.(id);
            }}
          />
        </label>
        <Button
          htmlType="button"
          disabled={!available || busy}
          icon={<PlusIcon className="size-4" />}
          onClick={() => open("new")}
        >
          {t("catalog.dynamicNew")}
        </Button>
        <Tooltip title={t("catalog.dynamicCopy")}>
          <Button
            htmlType="button"
            disabled={!available || busy || !selected}
            icon={<DocumentDuplicateIcon className="size-4" />}
            aria-label={t("catalog.dynamicCopy")}
            onClick={() => open("copy")}
          />
        </Tooltip>
        <Button
          htmlType="button"
          type="primary"
          disabled={!available || busy}
          icon={<CodeBracketIcon className="size-4" />}
          onClick={() => open("edit")}
        >
          {t("catalog.dynamicPageEditor")}
        </Button>
      </div>
      {mode !== "loading" && (
        <p className="mt-2 text-xs text-[var(--admin-muted)]">
          {t(
            mode === "database"
              ? "catalog.dynamicDatabaseHint"
              : mode === "session"
                ? "catalog.dynamicDraftHint"
                : "catalog.dynamicStorageUnavailable",
          )}
        </p>
      )}
      {selected && (
        <p className="mt-1 text-xs text-[var(--admin-muted)]">
          {t("catalog.dynamicReferences", { n: selected.references })}
        </p>
      )}
      {!!error && (
        <p role="alert" className="mt-2 text-xs text-red-600">
          {t("catalog.dynamicStorageUnavailable")}
        </p>
      )}
    </div>
  );
}
