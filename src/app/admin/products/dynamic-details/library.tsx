"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { App, Empty, Skeleton, Tooltip, Button } from "antd";
import { useLocalStorageState } from "ahooks";
import {
  CodeBracketIcon,
  DocumentDuplicateIcon,
  PencilSquareIcon,
  TrashIcon,
  PlusIcon,
} from "@heroicons/react/24/outline";
import AdminAntdProvider from "@/components/admin/antd-provider";
import {
  AdminRefreshButton,
  AdminViewSwitcher,
  type CollectionViewMode,
} from "@/components/admin/collection-controls";
import { AdminSubmitSearch } from "@/components/admin/search-icon";
import Pagination from "@/components/ui/pagination";
import { AdminRowActions, AdminRowAction } from "@/components/admin/row-actions";
import AdminMoreActions from "@/components/admin/more-actions";
import { Scaffold } from "@pod/components/Scaffold/Scaffold";
import styles from "@pod/features/(admin)/(main)/artworks/styles.module.css";
import { useAdminT } from "@/i18n/admin/client";
import type { DynamicPageSummary } from "@/modules/admin/dynamic-page/contracts";
import type { DynamicCatalogPage } from "@/modules/admin/dynamic-page/catalog-contract";
import { readDynamicCatalogPages, deleteDynamicPageDraft } from "../[id]/dynamic-page-actions";
import {
  readSessionDynamicLibrary,
  deleteSessionDynamicPage,
} from "@/modules/admin/dynamic-page/drafts";
export default function DynamicPageLibrary({ canPublish = false }: { canPublish?: boolean }) {
  return (
    <AdminAntdProvider>
      <App className="pod-native">
        <Library canPublish={canPublish} />
      </App>
    </AdminAntdProvider>
  );
}
function Library({ canPublish }: { canPublish: boolean }) {
  const t = useAdminT(),
    { modal } = App.useApp();
  const [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState<12 | 24 | 36 | 48>(12);
  const [data, setData] = useState<DynamicCatalogPage<DynamicPageSummary>>({
      items: [],
      total: 0,
      page: 1,
      pageSize: 12,
    }),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [mode, setMode] = useState<"loading" | "database" | "session" | "unavailable">("loading");
  const [storedView, setView] = useLocalStorageState<CollectionViewMode>(
    "mishop.admin.dynamic-details.view",
    { defaultValue: "list" },
  );
  const view: CollectionViewMode = storedView === "grid" ? "grid" : "list";
  const version = useRef(0);
  const refresh = useCallback(async () => {
    const v = ++version.current;
    setLoading(true);
    try {
      const result = await readDynamicCatalogPages({ page, pageSize, search });
      if (v !== version.current) return;
      if (result.ok) {
        setData(result.data);
        setMode("database");
        setError("");
      } else if (result.error === "not_configured" && process.env.NODE_ENV === "development") {
        const list = readSessionDynamicLibrary(sessionStorage).items.filter((p) =>
          p.name.toLowerCase().includes(search.trim().toLowerCase()),
        );
        const current = Math.min(page, Math.max(1, Math.ceil(list.length / pageSize)));
        setData({
          items: list.slice((current - 1) * pageSize, current * pageSize),
          total: list.length,
          page: current,
          pageSize,
        });
        setMode("session");
        setError("");
      } else {
        setMode("unavailable");
        setError(result.error);
      }
    } catch {
      if (v === version.current) {
        setMode("unavailable");
        setError("unavailable");
      }
    } finally {
      if (v === version.current) setLoading(false);
    }
  }, [page, pageSize, search]);
  useEffect(() => {
    void refresh();
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) void refresh();
    };
    window.addEventListener("mishop:dynamic-page-library-change", refresh);
    window.addEventListener("pageshow", restore);
    return () => {
      version.current++;
      window.removeEventListener("mishop:dynamic-page-library-change", refresh);
      window.removeEventListener("pageshow", restore);
    };
  }, [refresh]);
  const available = mode === "database" || mode === "session",
    canEdit = available && (canPublish || mode === "session");
  function open(item: DynamicPageSummary, copy = false) {
    window.location.assign(
      copy
        ? "/admin/products/dynamic-details/new?copy=" + encodeURIComponent(item.id)
        : "/admin/products/dynamic-details/" + encodeURIComponent(item.id),
    );
  }
  async function remove(item: DynamicPageSummary) {
    setBusy(true);
    setError("");
    try {
      if (mode === "session") deleteSessionDynamicPage(sessionStorage, item.id);
      else {
        const result = await deleteDynamicPageDraft(item.id, item.revision ?? 0);
        if (!result.ok) {
          setError(result.error);
          return;
        }
      }
      await refresh();
    } catch {
      setError("unavailable");
    } finally {
      setBusy(false);
    }
  }
  function confirmDelete(item: DynamicPageSummary) {
    modal.confirm({
      title: t("catalog.dynamicDeleteConfirm", { name: item.name }),
      okText: t("catalog.dynamicDelete"),
      okButtonProps: { danger: true },
      cancelText: t("catalog.dynamicKeepEditing"),
      onOk: () => remove(item),
    });
  }
  return (
    <Scaffold
      title={t("nav.dynamicPages")}
      cardWrap={false}
      actions={
        <Button
          type="primary"
          disabled={!canEdit || busy}
          href="/admin/products/dynamic-details/new"
          icon={<PlusIcon className="size-4" />}
        >
          {t("catalog.dynamicPageAdd")}
        </Button>
      }
    >
      <section className={styles.library} data-dynamic-page-library="" aria-busy={loading}>
        <div className={styles.toolbar} data-admin-collection-toolbar>
          <div className={styles.search_area}>
            <AdminSubmitSearch
              allowClear
              className="admin-search-control min-w-0 max-w-[300px] flex-1"
              aria-label={t("catalog.dynamicSearch")}
              placeholder={t("catalog.dynamicSearch")}
              onSearch={(value) => {
                setSearch(value);
                setPage(1);
              }}
            />
          </div>
          <div className={styles.toolbar_actions}>
            <AdminViewSwitcher value={view} onChange={setView} label={t("nav.dynamicPages")} />
            <AdminRefreshButton loading={loading} onRefresh={() => void refresh()} />
          </div>
        </div>
        {error && (
          <p role="alert" className="mb-4 text-sm text-red-600">
            {t(
              error === "referenced"
                ? "catalog.dynamicReferenced"
                : error === "conflict"
                  ? "catalog.dynamicConflict"
                  : "catalog.dynamicStorageUnavailable",
            )}
          </p>
        )}
        {loading ? (
          <div className={styles.grid} data-artwork-view={view} aria-hidden="true">
            {Array.from({ length: Math.max(6, data.items.length) }, (_, key) => (
              <div
                key={key}
                data-admin-collection-card
                className={styles.skeleton_card}
                data-artwork-card-view={view}
              >
                <Skeleton.Image active className={styles.skeleton_image} />
                <Skeleton active paragraph={{ rows: 1 }} />
              </div>
            ))}
          </div>
        ) : data.items.length ? (
          <div className={styles.grid} data-artwork-view={view}>
            {data.items.map((item) => (
              <article
                key={item.id}
                data-admin-collection-card
                className={styles.artwork}
                aria-label={item.name}
                data-artwork-card-view={view}
              >
                <button
                  type="button"
                  className={`${styles.thumbnail_link} disabled:cursor-default!`}
                  aria-label={item.name}
                  disabled={!canEdit}
                  onClick={() => open(item)}
                >
                  <span className="grid justify-items-center gap-2 text-xs text-[#626262]">
                    <CodeBracketIcon className="size-6 shrink-0" aria-hidden="true" />
                    {item.format.toUpperCase()}
                  </span>
                </button>
                <div className={styles.card_body}>
                  <button
                    type="button"
                    className={`${styles.name} max-w-full cursor-pointer text-start disabled:cursor-default`}
                    title={item.name}
                    disabled={!canEdit}
                    onClick={() => open(item)}
                  >
                    {item.name}
                  </button>
                  <div className={styles.meta}>
                    <span>{t("catalog.dynamicReferences", { n: item.references })}</span>
                  </div>
                </div>
                <div className={styles.action_bar} aria-busy={busy}>
                  <AdminRowActions>
                    <AdminRowAction
                      label={t("catalog.dynamicEdit")}
                      disabled={busy || !canEdit}
                      icon={
                        <PencilSquareIcon className="size-[18px] shrink-0" aria-hidden="true" />
                      }
                      onClick={() => open(item)}
                    />
                    <AdminRowAction
                      label={t("catalog.dynamicCopy")}
                      disabled={busy || !canEdit}
                      icon={
                        <DocumentDuplicateIcon
                          className="size-[18px] shrink-0"
                          aria-hidden="true"
                        />
                      }
                      onClick={() => open(item, true)}
                    />
                    <AdminMoreActions
                      label={t("nativeLibrary.moreDesignActions")}
                      disabled={busy}
                      items={[
                        {
                          key: "delete",
                          danger: true,
                          label: item.references ? (
                            <Tooltip title={t("catalog.dynamicReferenced")}>
                              <span
                                className="block pointer-events-auto"
                                tabIndex={0}
                                aria-disabled="true"
                                aria-label={t("catalog.dynamicReferenced")}
                              >
                                {t("catalog.dynamicDelete")}
                              </span>
                            </Tooltip>
                          ) : (
                            t("catalog.dynamicDelete")
                          ),
                          disabled: !!item.references || !canEdit,
                          icon: <TrashIcon className="size-4 shrink-0" aria-hidden="true" />,
                          onClick: () => confirmDelete(item),
                        },
                      ]}
                    />
                  </AdminRowActions>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="grid min-h-[320px] place-items-center rounded-[var(--pod-admin-card-radius)] border border-dashed border-[var(--pod-admin-border)] bg-[var(--pod-admin-subtle)]">
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
          </div>
        )}
        {data.total > 0 && (
          <div className="mt-[20px] flex justify-end border-t border-[var(--pod-admin-border)] pt-[14px]">
            <Pagination
              compact
              showSizeChanger
              showTotal
              current={data.page}
              pageSize={pageSize}
              total={data.total}
              onChange={(p, size) => {
                setPage(p);
                setPageSize(size as 12 | 24 | 36 | 48);
              }}
              pageSizeOptions={[12, 24, 36, 48]}
            />
          </div>
        )}
      </section>
    </Scaffold>
  );
}
