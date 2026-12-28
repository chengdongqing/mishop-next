"use client";
import {
  AdminCollectionAction,
  AdminRouteRefreshButton,
} from "@/components/admin/collection-controls";
import { CollectionRows } from "@/components/admin/collection-loading";
import SegmentedControl from "@/components/ui/segmented-control";
import { AdminRowAction, AdminRowActions } from "@/components/admin/row-actions";
import AdminMoreActions from "@/components/admin/more-actions";
import { collectionListClasses } from "@/components/admin/collection-view-styles";
import { AdminSubmitSearch } from "@/components/admin/search-icon";
import {
  Alert,
  Button,
  DatePicker,
  Drawer,
  Empty,
  Modal,
  Radio,
  Select,
  Spin,
  Switch,
  Tag,
} from "antd";
import { CalendarDaysIcon, ClockIcon, PencilSquareIcon } from "@heroicons/react/24/outline";
import AdminAntdProvider from "@/components/admin/antd-provider";
import { useLocale } from "next-intl";
import { useAdminT } from "@/i18n/admin/client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import dayjs from "dayjs";
import ProductThumbnail from "../products/thumbnail";
import { shopPrice } from "@/i18n/shop/messages";
import { launchAdminT } from "@/i18n/product-launch/admin";
import { launchError } from "@/i18n/product-launch/messages";
import { searchLaunchProducts, saveProductLaunch } from "./actions";
import {
  asIso,
  draftIssue,
  filterLaunches,
  launchCounts,
  launchStatus,
  payload,
  remainingParts,
  toDraft,
  type LaunchDraft,
  type LaunchFilter,
  type LaunchOption,
  type LaunchRow,
  type LaunchStatus,
} from "./model";
import { OperationsHero } from "@/components/admin/operations-layout";
import styles from "./launch-admin.module.css";

const panelHeaderClass = "mb-[16px] flex items-start gap-[12px]";
const stepClass =
  "grid h-[32px] min-w-[32px] shrink-0 place-items-center rounded-[9px] bg-[color-mix(in_srgb,var(--color-primary)_11%,var(--color-bg))] text-[13px] font-[650] text-[var(--action-text)]";
const errorClass = "mt-[7px] text-[12px] leading-[1.5] text-[var(--color-error,#d4380d)]";
type Props = {
  loading?: boolean;
  rows: LaunchRow[];
  initialOptions: LaunchOption[];
  serverNow: number;
};
const statuses = ["all", "upcoming", "open", "paused"] as const;
const colors: Record<LaunchStatus, string> = {
  upcoming: "processing",
  open: "success",
  paused: "default",
};
export default function LaunchEditor(props: Props) {
  return (
    <AdminAntdProvider>
      <LaunchAdminBody {...props} />
    </AdminAntdProvider>
  );
}
function Countdown({ start, now, locale }: { start: number; now: number; locale: string }) {
  const t = launchAdminT(locale);
  const parts = remainingParts(start, now);
  const fmt = new Intl.NumberFormat(locale, { useGrouping: false });
  return (
    <span className="wrap-anywhere text-[12px] text-[var(--action-text)] tabular-nums">
      {t("startsIn")}{" "}
      {parts.days > 0 && (
        <>
          {fmt.format(parts.days)}
          {t("days")}{" "}
        </>
      )}
      {fmt.format(parts.hours)}
      {t("hours")} {fmt.format(parts.minutes)}
      {t("minutes")}
    </span>
  );
}
function ProductIdentity({ product, locale }: { product: LaunchOption; locale: string }) {
  const t = launchAdminT(locale);
  return (
    <div className="flex min-w-0 items-center gap-[12px]">
      <ProductThumbnail src={product.pictureUrl} />
      <div className={styles.identityText}>
        <strong title={product.name}>{product.name}</strong>
        <span className={styles.muted}>
          #{product.id} · {shopPrice(locale, product.price)}
        </span>
        <span className={styles.muted}>
          {t("stock")}: {new Intl.NumberFormat(locale).format(Number(product.stock))}
        </span>
      </div>
    </div>
  );
}
function LaunchAdminBody({ rows, initialOptions, serverNow, loading = false }: Props) {
  const adminT = useAdminT();
  const locale = useLocale(),
    t = useMemo(() => launchAdminT(locale), [locale]),
    router = useRouter();
  const [modal, holder] = Modal.useModal();
  const [filter, setFilter] = useState<LaunchFilter>("all"),
    [query, setQuery] = useState(""),
    [now, setNow] = useState(serverNow),
    [zone, setZone] = useState("UTC");
  const [draft, setDraft] = useState<LaunchDraft | null>(null),
    [initial, setInitial] = useState(""),
    [options, setOptions] = useState(initialOptions),
    [keyword, setKeyword] = useState(""),
    [searching, setSearching] = useState(false),
    [searchError, setSearchError] = useState(false);
  const [attempted, setAttempted] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [listError, setListError] = useState(""),
    [acting, setActing] = useState<number | null>(null);
  const request = useRef(false);
  useEffect(() => {
    const anchor = performance.now();
    const tick = () => setNow(serverNow + Math.max(0, performance.now() - anchor));
    const first = setTimeout(() => {
      tick();
      setZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    }, 0);
    const timer = setInterval(tick, 15000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [serverNow]);
  const creating = !!draft && draft.expected.status === null;
  useEffect(() => {
    if (!creating) return;
    let active = true;
    const timeout = setTimeout(() => {
      setSearching(true);
      setSearchError(false);
      void searchLaunchProducts(keyword)
        .then((result) => {
          if (active) setOptions(result);
        })
        .catch(() => {
          if (active) {
            setOptions([]);
            setSearchError(true);
          }
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [creating, keyword]);
  const selectedProduct = draft?.product;
  const choices = useMemo(() => {
    const m = new Map(options.map((p) => [p.id, p]));
    if (selectedProduct) m.set(selectedProduct.id, selectedProduct);
    return m;
  }, [options, selectedProduct]);
  const counts = useMemo(() => launchCounts(rows, now), [rows, now]),
    filtered = useMemo(() => filterLaunches(rows, query, filter, now), [rows, query, filter, now]);
  const date = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: zone }),
    [locale, zone],
  );
  const formatDate = (iso: string | null) => (iso ? date.format(new Date(iso)) : "—");
  const open = (row?: LaunchRow) => {
    const next = toDraft(row);
    setDraft(next);
    setInitial(JSON.stringify(payload(next)));
    setKeyword("");
    setOptions(initialOptions);
    setError("");
    setAttempted(false);
    setSearchError(false);
  };
  const finish = () => {
    setDraft(null);
    setError("");
    setAttempted(false);
  };
  const close = () => {
    if (request.current) return;
    if (draft && JSON.stringify(payload(draft)) !== initial)
      modal.confirm({
        title: t("unsaved"),
        okText: t("close"),
        cancelText: t("cancel"),
        onOk: finish,
      });
    else finish();
  };
  const update = (patch: Partial<LaunchDraft>) => setDraft((d) => (d ? { ...d, ...patch } : null));
  const issue = draft ? draftIssue(draft, now) : null;
  const write = async (raw: unknown, isDrawer: boolean, id?: number) => {
    if (request.current) return;
    request.current = true;
    if (isDrawer) {
      setBusy(true);
      setError("");
    } else {
      setActing(id ?? null);
      setListError("");
    }
    try {
      const result = await saveProductLaunch(raw);
      if (result.ok) {
        if (isDrawer) finish();
        router.refresh();
      } else (isDrawer ? setError : setListError)(launchError(locale, result.error));
    } catch {
      (isDrawer ? setError : setListError)(launchError(locale, ""));
    } finally {
      request.current = false;
      setBusy(false);
      setActing(null);
    }
  };
  const save = () => {
    setAttempted(true);
    if (!draft || issue || request.current) return;
    void write(payload(draft), true);
  };
  const action = (row: LaunchRow, kind: "scheduled" | "paused" | "ordinary") => {
    if (request.current) return;
    const label = kind === "scheduled" ? "resume" : kind === "paused" ? "pause" : "ordinary";
    const note =
      kind === "scheduled" ? "resumeNote" : kind === "paused" ? "pausedNote" : "ordinaryNote";
    modal.confirm({
      title: t(label),
      content: t(note),
      okText: t(label),
      cancelText: t("cancel"),
      okButtonProps: { danger: kind === "ordinary" },
      onOk: () =>
        write(
          {
            productId: row.id,
            status: kind,
            startsAt: kind === "ordinary" ? null : asIso(row.launchStartsAt),
            expected: { status: row.launchStatus, startsAt: row.launchStartsAt },
          },
          false,
          row.id,
        ),
    });
  };
  return (
    <section className="min-w-0" data-launch-admin>
      {holder}
      <OperationsHero
        variant="launch"

        title={t("title")}
        actions={
          <AdminCollectionAction
            kind="create"
            disabled={loading || acting !== null}
            onClick={() => open()}
          />
        }
      />
      <section data-admin-collection-surface className="min-w-0">
        <div data-admin-collection-toolbar className="space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <AdminSubmitSearch
              disabled={loading}
              allowClear
              onSearch={setQuery}
              aria-label={t("search")}
              placeholder={t("search")}
              className="admin-search-control w-64 max-w-full"
            />
            <AdminRouteRefreshButton />
          </div>
          <div className="overflow-x-auto pb-1">
            <SegmentedControl
              as={Radio.Group}
              aria-label={t("filter")}
              optionType="button"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              options={statuses.map((v) => ({
                value: v,
                label: loading ? t(v) : `${t(v)} ${counts[v]}`,
              }))}
            />
          </div>
          {rows.length === 200 && <small className={styles.help}>{t("latestLimit")}</small>}
        </div>
        {listError && (
          <div className="px-[20px] py-[14px]">
            <Alert type="error" title={listError} closable onClose={() => setListError("")} />
          </div>
        )}
        <div data-admin-collection-view="list" className="overflow-x-auto">
          <table className={collectionListClasses.table + " min-w-[650px]"}>
            <thead className={collectionListClasses.heading}>
              <tr>
                <th scope="col" className="p-4 text-start">
                  {t("product")}
                </th>
                <th scope="col" className="w-56">
                  {t("launchTime")}
                </th>
                <th scope="col" className="w-32">
                  {t("state")}
                </th>
                <th scope="col" className="w-24">
                  {t("actions")}
                </th>
              </tr>
            </thead>
            <CollectionRows loading={loading} columns={4} count={filtered.length}>
              {filtered.map((row) => {
                const status = launchStatus(row, now),
                  iso = asIso(row.launchStartsAt);
                return (
                  <tr key={row.id} data-launch-product={row.id}>
                    <td className="p-4 text-start">
                      <ProductIdentity product={row} locale={locale} />
                    </td>
                    <td className="p-3">
                      <div className={styles.schedule}>
                        <span className="flex items-center gap-[7px] wrap-anywhere text-[13px] leading-[1.65] text-[var(--color-text-primary)]">
                          <CalendarDaysIcon className="size-4 shrink-0" aria-hidden />
                          {formatDate(iso)}
                        </span>
                        {status === "upcoming" && iso && (
                          <Countdown start={Date.parse(iso)} now={now} locale={locale} />
                        )}
                      </div>
                    </td>
                    <td className="p-3">
                      <div className={styles.status}>
                        <Tag color={colors[status]}>{t(status)}</Tag>
                        {!row.enabled && <small className={styles.muted}>{t("unpublished")}</small>}
                      </div>
                    </td>
                    <td>
                      <AdminRowActions>
                        <AdminRowAction
                          label={t("editShort")}
                          disabled={acting !== null || !row.enabled}
                          icon={<PencilSquareIcon className="size-5" />}
                          onClick={() => open(row)}
                        />
                        <AdminMoreActions
                          disabled={acting !== null}
                          items={[
                            {
                              key: "pause",
                              disabled: !row.enabled || !iso,
                              label: t(row.launchStatus === "paused" ? "resume" : "pause"),
                              onClick: () =>
                                action(row, row.launchStatus === "paused" ? "scheduled" : "paused"),
                            },
                            {
                              key: "ordinary",
                              danger: true,
                              label: t("ordinary"),
                              onClick: () => action(row, "ordinary"),
                            },
                          ]}
                        />
                      </AdminRowActions>
                    </td>
                  </tr>
                );
              })}
              {!loading && !filtered.length && (
                <tr>
                  <td colSpan={4} className="py-12">
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description={rows.length ? t("noMatches") : t("empty")}
                    />
                  </td>
                </tr>
              )}
            </CollectionRows>
          </table>
        </div>
      </section>
      <Drawer
        title={draft?.expected.status ? t("edit") : t("create")}
        size={"min(720px,100vw)"}
        open={!!draft}
        onClose={close}
        mask={{ closable: false }}
        keyboard={!busy}
        destroyOnHidden
        footer={
          <div className={styles.drawerFooter}>
            <Button disabled={busy} onClick={close}>
              {t("cancel")}
            </Button>
            <Button type="primary" loading={busy} onClick={save}>
              {adminT("common.save")}
            </Button>
          </div>
        }
      >
        {draft && (
          <div className="grid min-w-0 gap-[16px]">
            <section className={styles.panel}>
              <header className={panelHeaderClass}>
                <span className={stepClass}>01</span>
                <div>
                  <h3>{t("choose")}</h3>
                  <p className={styles.help}>{t("productHelp")}</p>
                </div>
              </header>
              {creating && (
                <label className={styles.field}>
                  <span>{t("product")}</span>
                  <Select<number>
                    className="admin-search-select"
                    aria-label={t("choose")}
                    showSearch={{
                      filterOption: false,
                      searchValue: keyword,
                      onSearch: (v) => {
                        setKeyword(v.slice(0, 100));
                        setSearching(true);
                        setSearchError(false);
                      },
                    }}

                    loading={searching}

                    placeholder={t("search")}
                    value={draft.product?.id}
                    onChange={(id) => update({ product: choices.get(id) ?? null })}
                    options={[...choices.values()].map((p) => ({ value: p.id, label: p.name }))}
                    optionRender={(o) => {
                      const product = choices.get(Number(o.value));
                      return product ? (
                        <ProductIdentity product={product} locale={locale} />
                      ) : (
                        o.label
                      );
                    }}
                    notFoundContent={
                      searching ? (
                        <Spin size="small" />
                      ) : searchError ? (
                        t("searchFailed")
                      ) : (
                        t("noProducts")
                      )
                    }
                    status={attempted && issue === "productRequired" ? "error" : undefined}
                  />
                </label>
              )}
              {draft.product && (
                <div className={styles.productPreview}>
                  <span className={styles.muted}>{t("currentProduct")}</span>
                  <ProductIdentity product={draft.product} locale={locale} />
                </div>
              )}
              {attempted && issue === "productRequired" && <p className={errorClass}>{t(issue)}</p>}
            </section>
            <section className={styles.panel}>
              <header className={panelHeaderClass}>
                <span className={stepClass}>02</span>
                <div>
                  <h3>{t("launchTime")}</h3>
                  <p className={styles.help}>
                    {t("timezone")}: {zone}
                  </p>
                </div>
              </header>
              <label className={styles.field}>
                <span>{t("time")}</span>
                <DatePicker
                  showTime
                  format="YYYY-MM-DD HH:mm:ss"
                  value={draft.startsAt ? dayjs(draft.startsAt) : null}
                  onChange={(v) => update({ startsAt: v ? v.toISOString() : null })}
                  placeholder={t("selectTime")}
                  status={
                    attempted && (issue === "timeRequired" || issue === "futureRequired")
                      ? "error"
                      : undefined
                  }
                />
              </label>
              {attempted && (issue === "timeRequired" || issue === "futureRequired") && (
                <p className={errorClass}>{t(issue)}</p>
              )}
              {draft.startsAt && (
                <div className={styles.timePreview}>
                  <ClockIcon className="size-6 shrink-0" aria-hidden />
                  <div>
                    <strong>{t("preview")}</strong>
                    <p>{formatDate(draft.startsAt)}</p>
                    {draft.status === "scheduled" && Date.parse(draft.startsAt) > now ? (
                      <Countdown start={Date.parse(draft.startsAt)} now={now} locale={locale} />
                    ) : (
                      <span>{t(draft.status === "paused" ? "paused" : "open")}</span>
                    )}
                  </div>
                </div>
              )}
            </section>
            <section className={styles.panel}>
              <header className={panelHeaderClass}>
                <span className={stepClass}>03</span>
                <div>
                  <h3>{t("state")}</h3>
                </div>
              </header>
              <div className={styles.enableBox}>
                <div>
                  <strong>{t(draft.status === "scheduled" ? "enable" : "paused")}</strong>
                  <p className={styles.help}>
                    {t(draft.status === "scheduled" ? "enabledNote" : "pausedNote")}
                  </p>
                </div>
                <Switch
                  aria-label={t("enable")}
                  checked={draft.status === "scheduled"}
                  onChange={(checked) => update({ status: checked ? "scheduled" : "paused" })}
                />
              </div>
              <p className={styles.help}>{t("previewHelp")}</p>
            </section>
            {error && <Alert type="error" showIcon title={error} />}
          </div>
        )}
      </Drawer>
    </section>
  );
}
