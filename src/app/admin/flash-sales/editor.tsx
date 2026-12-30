"use client";
import LocalizedTextInput from "@/components/admin/localized-text-input";
import {
  getLocalizedFieldTranslations,
  setLocalizedFieldTranslations,
} from "@/i18n/localized-content";
import {
  AdminCollectionAction,
  AdminRouteRefreshButton,
} from "@/components/admin/collection-controls";
import { CollectionRows } from "@/components/admin/collection-loading";
import SegmentedControl from "@/components/ui/segmented-control";
import { AdminRowAction, AdminRowActions } from "@/components/admin/row-actions";
import { collectionListClasses } from "@/components/admin/collection-view-styles";
import { useAdminT } from "@/i18n/admin/client";
import { AdminSubmitSearch } from "@/components/admin/search-icon";
import {
  Alert,
  Button,
  DatePicker,
  Drawer,
  Empty,
  InputNumber,
  Modal,
  Progress,
  Radio,
  Switch,
  Tag,
  Tooltip,
} from "antd";
import {
  PencilSquareIcon,
  PlusIcon,
  ArrowPathIcon,
  LockClosedIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import AdminAntdProvider from "@/components/admin/antd-provider";
import { useLocale } from "next-intl";
import dayjs from "dayjs";
import { useState, useEffect, useMemo, useRef } from "react";
import { flashAdminLabels, flashAdminError } from "@/i18n/flash-sale/admin";
import type { AdminFlashSession } from "@/modules/flash-sale/admin";
import type { FlashCatalogSku } from "@/modules/flash-sale/admin-catalog";
import { shopPrice } from "@/i18n/shop/messages";
import { saveFlashActivity, toggleFlashActivity, refreshFlashSkus } from "./actions";
import { useRouter } from "next/navigation";
import ProductThumbnail from "../products/thumbnail";
import CatalogPicker from "./catalog-picker";
import {
  addVariants,
  removeVariant,
  toDraft,
  eventStatus,
  eventTotals,
  eligibilityForEvent,
  draftError,
  type EventStatus,
  type FlashDraft,
  type DraftItem,
} from "./model";
import { OperationsHero } from "@/components/admin/operations-layout";
import styles from "./flash-admin.module.css";

const panelTitleClass = "m-0 text-[16px] font-[650] text-[var(--color-text-primary)]";
const panelHeadClass = "mb-[14px] flex flex-wrap items-start justify-between gap-[14px]";
const fieldHelpClass = "text-[11px] leading-[1.5] text-[var(--color-text-secondary)]";
const errorClass = "text-[12px] leading-[1.45] text-[var(--color-error,#d4380d)]";
const footerActionsClass = "flex items-center justify-end gap-[8px]";
type Props = {
  loading?: boolean;
  sessions: AdminFlashSession[];
  options: FlashCatalogSku[];
  ready: boolean;
  serverNow?: number;
};
const colors: Record<EventStatus, string> = {
  active: "success",
  upcoming: "processing",
  ended: "default",
  disabled: "default",
};
const statusList = ["all", "active", "upcoming", "ended", "disabled"] as const;
type Filter = (typeof statusList)[number];
const eligibilityKey = {
  unpublished: "unpublished",
  customized: "customized",
  price: "invalidPrice",
  launchPaused: "launchPaused",
  launchFuture: "launchFuture",
} as const;
export default function FlashAdmin(props: Props) {
  return (
    <AdminAntdProvider>
      <FlashAdminBody {...props} />
    </AdminAntdProvider>
  );
}
function FlashAdminBody({ sessions, options, ready, serverNow, loading = false }: Props) {
  const adminT = useAdminT();
  const locale = useLocale(),
    { t, u } = flashAdminLabels(locale),
    router = useRouter(),
    [modal, holder] = Modal.useModal();
  const [metadata, setMetadata] = useState(() => new Map(options.map((o) => [o.skuId, o]))),
    [filter, setFilter] = useState<Filter>("all"),
    [query, setQuery] = useState(""),
    [now, setNow] = useState(serverNow ?? Date.now()),
    [zone, setZone] = useState("UTC"),
    [draft, setDraft] = useState<FlashDraft | null>(null),
    [initial, setInitial] = useState(""),
    [picker, setPicker] = useState(false),
    [attempted, setAttempted] = useState(false),
    [busy, setBusy] = useState(false),
    [refreshing, setRefreshing] = useState(false),
    [error, setError] = useState(""),
    [listError, setListError] = useState(""),
    [warning, setWarning] = useState(""),
    [toggling, setToggling] = useState<number | null>(null);
  const refreshVersion = useRef(0),
    saving = useRef(false);
  useEffect(() => {
    setMetadata((prev) => {
      const next = new Map(prev);
      for (const v of options) next.set(v.skuId, v);
      return next;
    });
  }, [options]);
  useEffect(() => {
    setZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const date = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: zone,
  });
  const fmt = (s: string) => date.format(new Date(s));
  const counts = useMemo(
    () =>
      sessions.reduce(
        (a, s) => {
          a[eventStatus(s, now)]++;
          return a;
        },
        { active: 0, upcoming: 0, ended: 0, disabled: 0 },
      ),
    [sessions, now],
  );
  const filtered = sessions.filter(
    (s) =>
      (filter === "all" || eventStatus(s, now) === filter) &&
      (!query.trim() || s.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())),
  );
  const update = (patch: Partial<FlashDraft>) => setDraft((d) => (d ? { ...d, ...patch } : null));
  const change = (id: number, patch: Partial<DraftItem>) =>
    setDraft((d) =>
      d ? { ...d, items: d.items.map((i) => (i.skuId === id ? { ...i, ...patch } : i)) } : null,
    );
  const refresh = async (ids: number[]) => {
    const generation = ++refreshVersion.current;
    if (!ids.length) {
      setRefreshing(false);
      return;
    }
    setRefreshing(true);
    setWarning("");
    try {
      const result = await refreshFlashSkus(ids);
      if (refreshVersion.current === generation)
        setMetadata((prev) => {
          const next = new Map(prev);
          for (const id of ids) next.delete(id);
          for (const option of result) next.set(option.skuId, option);
          return next;
        });
    } catch {
      if (refreshVersion.current === generation) setWarning(u("refreshFailed"));
    } finally {
      if (refreshVersion.current === generation) setRefreshing(false);
    }
  };
  const open = (session?: AdminFlashSession) => {
    setError("");
    setWarning("");
    setAttempted(false);
    const time = Date.now();
    const next = session
      ? toDraft(session)
      : {
          title: "",
          startsAt: new Date(time).toISOString(),
          endsAt: new Date(time + 3600000).toISOString(),
          enabled: false,
          items: [],
        };
    setInitial(JSON.stringify(next));
    setDraft(next);
    void refresh(next.items.map((i) => i.skuId));
  };
  const finish = () => {
    refreshVersion.current++;
    setPicker(false);
    setDraft(null);
    setRefreshing(false);
    setError("");
  };
  const close = () => {
    if (busy) return;
    if (draft && JSON.stringify(draft) !== initial) {
      modal.confirm({
        title: u("discardTitle"),
        content: u("discardBody"),
        okText: u("discard"),
        cancelText: t("cancel"),
        okButtonProps: { danger: true },
        onOk: finish,
      });
      return;
    }
    finish();
  };
  const issues = draft ? draftError(draft, metadata) : null;
  const save = async () => {
    if (!draft || busy || saving.current) return;
    setAttempted(true);
    setError("");
    if (draftError(draft, metadata).invalid) {
      setError(u("fixErrors"));
      return;
    }
    saving.current = true;
    setBusy(true);
    try {
      const payload = {
        id: draft.id,
        title: draft.title.trim(),
        expectedTitle: draft.id ? (JSON.parse(initial) as FlashDraft).title : undefined,
        translations: draft.translations,
        expectedTranslations: draft.expectedTranslations,
        startsAt: draft.startsAt,
        endsAt: draft.endsAt,
        enabled: draft.enabled,
        items: draft.items.map(({ skuId, price, capacity, perUserLimit }) => ({
          skuId,
          price,
          capacity,
          perUserLimit,
        })),
      };
      const result = await saveFlashActivity(payload);
      if (result.ok) {
        finish();
        router.refresh();
      } else setError(flashAdminError(locale, result.error));
    } catch {
      setError(t("error"));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const toggle = (session: AdminFlashSession) => {
    const expected = session.enabled;
    modal.confirm({
      title: expected ? u("deactivate") : u("activate"),
      content: expected ? u("deactivateNote") : u("activateNote"),
      okText: expected ? u("deactivate") : u("activate"),
      cancelText: t("cancel"),
      onOk: async () => {
        setToggling(session.id);
        setListError("");
        try {
          const result = await toggleFlashActivity(session.id, expected);
          if (result.ok) router.refresh();
          else setListError(flashAdminError(locale, result.error));
        } catch {
          setListError(t("error"));
        } finally {
          setToggling(null);
        }
      },
    });
  };
  return (
    <section className="min-w-0">
      {holder}
      <OperationsHero
        variant="flash"

        title={t("title")}
        actions={
          <AdminCollectionAction
            kind="create"
            disabled={loading || !ready}
            onClick={() => open()}
          />
        }
      />
      <section data-admin-collection-surface className="min-w-0">
        <div data-admin-collection-toolbar className="space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <AdminSubmitSearch
              disabled={loading}
              aria-label={u("searchEvents")}
              placeholder={u("searchEvents")}
              className="admin-search-control w-64 max-w-full"
              allowClear
              onSearch={setQuery}
            />
            <AdminRouteRefreshButton />
          </div>
          <div className="overflow-x-auto pb-1">
            <SegmentedControl
              as={Radio.Group}
              aria-label={u("all")}
              optionType="button"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              options={statusList.map((v) => ({
                value: v,
                label: loading ? u(v) : `${u(v)} ${v === "all" ? sessions.length : counts[v]}`,
              }))}
            />
          </div>
          {sessions.length === 100 && <small className={styles.help}>{u("latestLimit")}</small>}
        </div>
        {listError && (
          <div className="p-4">
            <Alert type="error" title={listError} closable onClose={() => setListError("")} />
          </div>
        )}
        {!loading && !ready ? (
          <div className="p-5">
            <Alert type="warning" title={t("migration")} />
          </div>
        ) : (
          <div data-admin-collection-view="list" className="overflow-x-auto">
            <table className={collectionListClasses.table + " min-w-[650px]"}>
              <thead className={collectionListClasses.heading}>
                <tr>
                  <th scope="col" className="p-4 text-start">
                    {u("sessions")}
                  </th>
                  <th scope="col" className="w-[36%]">
                    {t("reserved")}
                  </th>
                  <th scope="col" className="w-32">
                    {adminT("common.actions")}
                  </th>
                </tr>
              </thead>
              <CollectionRows loading={loading} columns={3} count={filtered.length}>
                {filtered.map((s) => {
                  const status = eventStatus(s, now),
                    total = eventTotals(s, metadata);
                  return (
                    <tr key={s.id} data-flash-event={s.id}>
                      <td className="p-4 text-start">
                        <h3 className="m-0 mb-[6px] flex flex-wrap items-center gap-[8px] wrap-anywhere text-[17px] font-[650] text-[var(--color-text-primary)]">
                          {s.title}
                          <Tag color={colors[status]}>{u(status)}</Tag>
                        </h3>
                        <p className="wrap-anywhere text-[12px] leading-[1.5] text-[var(--color-text-secondary)]">
                          {fmt(s.startsAt)} – {fmt(s.endsAt)}
                        </p>
                        <div className={styles.thumbnails}>
                          {s.items.slice(0, 3).map((item) => (
                            <ProductThumbnail
                              key={item.id}
                              src={metadata.get(item.skuId)?.pictureUrl}
                            />
                          ))}
                          <small className={styles.metric}>
                            {s.items.length} {u("variantList")}
                          </small>
                        </div>
                      </td>
                      <td className="p-4 text-start">
                        <p className={styles.metric}>
                          {t("reserved")} <strong>{total.reserved}</strong> / {total.capacity}
                        </p>
                        <Progress
                          percent={
                            total.capacity
                              ? Math.min(100, Math.round((total.reserved / total.capacity) * 100))
                              : 0
                          }
                          size="small"
                          showInfo={false}
                          strokeColor="var(--color-primary)"
                        />
                        <div className="flex flex-wrap gap-x-3">
                          <span className={styles.metric}>
                            {u("remainingQuota")}: {total.remaining}
                          </span>
                          <span className={styles.metric}>
                            {u("availableNow")}: {status === "active" ? total.available : 0}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="flex items-center justify-center gap-2">
                          <Switch
                            checked={s.enabled}
                            disabled={toggling !== null}
                            aria-label={s.enabled ? u("deactivate") : u("activate")}
                            onChange={() => toggle(s)}
                          />
                          <AdminRowActions>
                            <AdminRowAction
                              label={t("edit")}
                              icon={<PencilSquareIcon className="size-5" />}
                              onClick={() => open(s)}
                            />
                          </AdminRowActions>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!loading && !filtered.length && (
                  <tr>
                    <td colSpan={3} className="py-12">
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description={sessions.length ? u("noMatches") : t("empty")}
                      />
                    </td>
                  </tr>
                )}
              </CollectionRows>
            </table>
          </div>
        )}
      </section>
      <Drawer
        open={!!draft}
        size={"min(1200px, 100vw)"}
        title={draft?.id ? `${t("edit")} · ${draft.title}` : t("create")}
        onClose={close}
        mask={{ closable: false }}
        keyboard={!busy && !picker}
        destroyOnHidden
        footer={
          <div className={styles.footer}>
            <span className={styles.selectionCount}>
              {u("selectedSkus")} <strong>{draft?.items.length ?? 0}</strong> / 100
            </span>
            <div className={footerActionsClass}>
              <Button onClick={close} disabled={busy}>
                {t("cancel")}
              </Button>
              <Button type="primary" onClick={save} loading={busy} disabled={refreshing}>
                {adminT("common.save")}
              </Button>
            </div>
          </div>
        }
      >
        {draft && issues && (
          <div className="grid gap-[18px]">
            <section className={styles.drawerPanel}>
              <div className={panelHeadClass}>
                <h3 className={panelTitleClass}>{u("basic")}</h3>
                {draft.id && (
                  <Tag color={colors[eventStatus(draft, now)]}>{u(eventStatus(draft, now))}</Tag>
                )}
              </div>
              <div className={styles.basicGrid}>
                <div className={styles.field}>
                  <label htmlFor="flash-event-title">{t("name")} *</label>
                  <LocalizedTextInput
                    id="flash-event-title"
                    label={t("name")}
                    value={draft.title}
                    translations={getLocalizedFieldTranslations(draft.translations, "title")}
                    onChange={(title, values) =>
                      update({
                        title,
                        translations: setLocalizedFieldTranslations(
                          draft.translations,
                          "title",
                          values,
                        ),
                      })
                    }
                    maxLength={120}
                    placeholder={u("namePlaceholder")}
                    disabled={busy}
                    required
                  />
                  {attempted && issues.name && (
                    <span className={errorClass}>{u("requiredTitle")}</span>
                  )}
                </div>
                <div className={styles.field}>
                  <label>{u("period")} *</label>
                  <DatePicker.RangePicker
                    aria-label={u("period")}
                    placeholder={[t("start"), t("end")]}
                    showTime
                    allowClear={false}
                    value={[dayjs(draft.startsAt), dayjs(draft.endsAt)]}
                    status={attempted && issues.dates ? "error" : undefined}
                    onChange={(v) =>
                      v?.[0] &&
                      v?.[1] &&
                      update({ startsAt: v[0].toISOString(), endsAt: v[1].toISOString() })
                    }
                    disabled={busy}
                  />
                  <small className={fieldHelpClass}>
                    {t("utc")} · {zone}
                  </small>
                  {attempted && issues.dates && (
                    <span className={errorClass}>{u("requiredDates")}</span>
                  )}
                </div>
              </div>
              <div className={styles.enableBox}>
                <Switch
                  aria-label={t("enabled")}
                  checked={draft.enabled}
                  disabled={busy}
                  onChange={(enabled) => update({ enabled })}
                />
                <div>
                  <strong>{draft.enabled ? t("enabled") : t("disabled")}</strong>
                  <p className={styles.help}>{draft.enabled ? u("canBuy") : u("draftOnly")}</p>
                </div>
              </div>
            </section>
            <section className={styles.drawerPanel}>
              <div className={panelHeadClass}>
                <div>
                  <h3 className={panelTitleClass}>
                    {u("selectedSkus")} ({draft.items.length})
                  </h3>
                  <p className={styles.help}>{u("quotaHint")}</p>
                </div>
                <div className={footerActionsClass}>
                  {draft.items.length > 0 && (
                    <Tooltip title={u("refresh")}>
                      <Button
                        aria-label={u("refresh")}
                        icon={<ArrowPathIcon className="size-4" />}
                        loading={refreshing}
                        disabled={busy}
                        onClick={() => refresh(draft.items.map((i) => i.skuId))}
                      />
                    </Tooltip>
                  )}
                  <Button
                    type="primary"
                    icon={<PlusIcon className="size-4" />}
                    disabled={busy || draft.items.length >= 100}
                    onClick={() => setPicker(true)}
                  >
                    {u("chooseProducts")}
                  </Button>
                </div>
              </div>
              {draft.items.some((i) => i.existing) && (
                <Alert type="info" showIcon title={u("lockedHint")} className="mb-3" />
              )}
              {warning && <Alert type="warning" title={warning} className="mb-3" />}
              {!draft.items.length ? (
                <div className="px-4 py-11 text-center">
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description={
                      <>
                        <strong>{u("noSkus")}</strong>
                        <p className={styles.help}>{u("noSkusHint")}</p>
                      </>
                    }
                  ></Empty>
                  {attempted && issues.items && <p className={errorClass}>{u("requiredSkus")}</p>}
                </div>
              ) : (
                <div className="grid gap-[10px]">
                  <div className={styles.skuHead}>
                    <span>{u("variantList")}</span>
                    <span>
                      {t("regular")} / {u("liveStock")}
                    </span>
                    <span>{t("price")} *</span>
                    <span>{t("stock")} *</span>
                    <span>{t("limit")}</span>
                    <span />
                  </div>
                  {draft.items.map((item) => {
                    const option = metadata.get(item.skuId),
                      row = attempted ? issues.rows.get(item.skuId) : undefined;
                    const quota = Math.max(0, (item.capacity ?? 0) - item.reserved),
                      stock = Math.max(0, option?.stocks ?? 0);
                    return (
                      <div
                        key={item.skuId}
                        className={styles.selectedRow}
                        data-error={!!row}
                        data-flash-sku={item.skuId}
                      >
                        <div className={styles.selectedIdentity}>
                          <ProductThumbnail src={option?.pictureUrl} />
                          <div className="min-w-0">
                            <strong title={option?.name}>
                              {option?.name ?? `${u("unavailable")} #${item.skuId}`}
                            </strong>
                            <small>{option?.skuName ?? `#${item.skuId}`}</small>
                            {option &&
                              eligibilityForEvent(option, draft.startsAt) !== "eligible" && (
                                <Tag color="error">
                                  {u(
                                    eligibilityKey[
                                      eligibilityForEvent(
                                        option,
                                        draft.startsAt,
                                      ) as keyof typeof eligibilityKey
                                    ],
                                  )}
                                </Tag>
                              )}
                            {row?.eligible && <p className={errorClass}>{u(row.eligible)}</p>}
                          </div>
                        </div>
                        <div className={styles.field}>
                          <span className={styles.mobileLabel}>
                            {t("regular")} / {u("liveStock")}
                          </span>
                          <span className="text-[14px] font-semibold text-[var(--color-text-primary)] tabular-nums">
                            {option ? shopPrice(locale, option.price) : "—"}
                          </span>
                          <small className={fieldHelpClass}>
                            {u("liveStock")}: {option?.stocks ?? "—"}
                          </small>
                        </div>
                        <div className={styles.field}>
                          <label className={styles.mobileLabel}>{t("price")}</label>
                          <InputNumber<string>
                            stringMode
                            precision={2}
                            min="0.01"
                            value={item.price || null}
                            aria-label={`${t("price")} ${option?.skuName ?? item.skuId}`}
                            placeholder="0.00"
                            status={row?.price ? "error" : undefined}
                            disabled={busy}
                            onChange={(v) => change(item.skuId, { price: v ?? "" })}
                          />
                          {row?.price && <span className={errorClass}>{u(row.price)}</span>}
                        </div>
                        <div className={styles.field}>
                          <label className={styles.mobileLabel}>{t("stock")}</label>
                          <InputNumber
                            min={1}
                            max={1000000}
                            precision={0}
                            aria-label={`${t("stock")} ${option?.skuName ?? item.skuId}`}
                            value={item.capacity}
                            status={row?.capacity ? "error" : undefined}
                            disabled={busy}
                            onChange={(capacity) => change(item.skuId, { capacity })}
                          />
                          <small className={fieldHelpClass}>
                            {t("reserved")}: {item.reserved} · {u("stockCovered")}:{" "}
                            {option && eligibilityForEvent(option, draft.startsAt) === "eligible"
                              ? Math.min(quota, stock)
                              : 0}
                          </small>
                          {quota > stock && option && (
                            <Tooltip title={u("stockWarning")}>
                              <Tag
                                color="warning"
                                style={{
                                  margin: 0,
                                  width: "max-content",
                                  maxWidth: "100%",
                                  whiteSpace: "normal",
                                }}
                              >
                                {u("stockOver")}
                              </Tag>
                            </Tooltip>
                          )}
                          {row?.capacity && <span className={errorClass}>{u(row.capacity)}</span>}
                        </div>
                        <div className={styles.field}>
                          <span className={styles.mobileLabel}>{t("limit")}</span>
                          <InputNumber
                            min={1}
                            max={100}
                            precision={0}
                            aria-label={`${t("limit")} ${option?.skuName ?? item.skuId}`}
                            placeholder={u("limitHint")}
                            value={item.perUserLimit}
                            disabled={busy}
                            status={row?.limit ? "error" : undefined}
                            onChange={(perUserLimit) => change(item.skuId, { perUserLimit })}
                          />
                          {row?.limit && <span className={errorClass}>{u(row.limit)}</span>}
                        </div>
                        <div>
                          {item.existing ? (
                            <Tooltip title={u("locked")}>
                              <span
                                className="inline-flex size-8 items-center justify-center text-[var(--color-text-muted)]"
                                aria-label={u("locked")}
                              >
                                <LockClosedIcon className="size-4" />
                              </span>
                            </Tooltip>
                          ) : (
                            <Tooltip title={t("remove")}>
                              <Button
                                danger
                                type="text"
                                aria-label={`${t("remove")} ${option?.skuName ?? item.skuId}`}
                                icon={<TrashIcon className="size-4" />}
                                disabled={busy}
                                onClick={() =>
                                  setDraft((d) => (d ? removeVariant(d, item.skuId) : null))
                                }
                              />
                            </Tooltip>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
            {error && <Alert type="error" title={error} showIcon role="alert" />}
          </div>
        )}
      </Drawer>
      {picker && draft && (
        <CatalogPicker
          already={new Set(draft.items.map((i) => i.skuId))}
          startsAt={draft.startsAt}
          maximum={100 - draft.items.length}
          onCancel={() => setPicker(false)}
          onAdd={(items) => {
            setMetadata((prev) => {
              const next = new Map(prev);
              for (const item of items) next.set(item.skuId, item);
              return next;
            });
            setDraft((d) => (d ? addVariants(d, items) : null));
            setPicker(false);
          }}
        />
      )}
    </section>
  );
}
