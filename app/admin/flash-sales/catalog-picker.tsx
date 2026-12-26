"use client";
import { Alert, Button, Checkbox, Empty, Input, Modal, Skeleton, Tag } from "antd";
import { useLocale } from "next-intl";
import { useEffect, useRef, useState } from "react";
import {
  MagnifyingGlassIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";
import type {
  FlashCatalogPage,
  FlashCatalogProduct,
  FlashCatalogSku,
} from "@/modules/flash-sale/admin-catalog";
import { flashAdminLabels } from "@/i18n/flash-sale/admin";
import { shopPrice } from "@/i18n/shop/messages";
import ProductThumbnail from "../products/thumbnail";
import { findFlashProducts, findFlashSkus } from "./actions";
import styles from "./flash-admin.module.css";

const pickerPaneClass =
  "flex min-w-0 flex-col overflow-hidden rounded-[12px] border border-[var(--color-border)] bg-[var(--color-bg)]";
import { eligibilityForEvent } from "./model";
const eligibilityKey = {
  unpublished: "unpublished",
  customized: "customized",
  price: "invalidPrice",
  launchPaused: "launchPaused",
  launchFuture: "launchFuture",
} as const;
function useSearchResult<T>(
  search: () => Promise<FlashCatalogPage<T>>,
  dependencies: readonly unknown[],
) {
  const [state, setState] = useState<{
    data: FlashCatalogPage<T> | null;
    loading: boolean;
    error: boolean;
  }>({ data: null, loading: true, error: false });
  const version = useRef(0);
  useEffect(() => {
    const n = ++version.current;
    setState({ data: null, loading: true, error: false });
    const timeout = setTimeout(() => {
      void search()
        .then((data) => {
          if (version.current === n) setState({ data, loading: false, error: false });
        })
        .catch(() => {
          if (version.current === n) setState({ data: null, loading: false, error: true });
        });
    }, 200);
    return () => {
      version.current++;
      clearTimeout(timeout);
    };
  }, dependencies);
  return state;
}
function Paged({
  page,
  more,
  onPage,
  loading,
}: {
  page: number;
  more: boolean;
  onPage: (n: number) => void;
  loading: boolean;
}) {
  const { u } = flashAdminLabels(useLocale());
  return (
    <div className="mt-auto flex items-center justify-center gap-[12px] border-t border-[var(--color-border)] px-[12px] py-[8px] text-[12px] text-[var(--color-text-secondary)]">
      <Button
        size="small"
        aria-label={u("previous")}
        disabled={page === 1 || loading}
        onClick={() => onPage(page - 1)}
        icon={<ChevronLeftIcon className="size-4 rtl:rotate-180" />}
      />
      <span>
        {u("page")} {page}
      </span>
      <Button
        size="small"
        aria-label={u("next")}
        disabled={!more || loading}
        onClick={() => onPage(page + 1)}
        icon={<ChevronRightIcon className="size-4 rtl:rotate-180" />}
      />
    </div>
  );
}
export default function CatalogPicker({
  already,
  startsAt,
  maximum,
  onCancel,
  onAdd,
}: {
  already: ReadonlySet<number>;
  startsAt: string;
  maximum: number;
  onCancel: () => void;
  onAdd: (items: FlashCatalogSku[]) => void;
}) {
  const locale = useLocale(),
    { t, u } = flashAdminLabels(locale),
    [query, setQuery] = useState(""),
    [productPage, setProductPage] = useState(1),
    [product, setProduct] = useState<FlashCatalogProduct | null>(null),
    [skuQuery, setSkuQuery] = useState(""),
    [skuPage, setSkuPage] = useState(1),
    [selection, setSelection] = useState<Map<number, FlashCatalogSku>>(() => new Map()),
    [retry, setRetry] = useState(0);
  const productSearch = useSearchResult(
    () => findFlashProducts(query, productPage),
    [query, productPage, retry],
  );
  const skuSearch = useSearchResult(
    () =>
      product
        ? findFlashSkus(product.id, skuQuery, skuPage)
        : Promise.resolve({ rows: [], page: 1, hasMore: false }),
    [product?.id, skuQuery, skuPage, retry],
  );
  const current = skuSearch.data?.rows ?? [],
    eligible = current.filter(
      (s) => eligibilityForEvent(s, startsAt) === "eligible" && !already.has(s.skuId),
    ),
    checked = eligible.filter((s) => selection.has(s.skuId)).length;
  const check = (sku: FlashCatalogSku, value: boolean) =>
    setSelection((prev) => {
      const next = new Map(prev);
      if (
        value &&
        !already.has(sku.skuId) &&
        eligibilityForEvent(sku, startsAt) === "eligible" &&
        next.size < maximum
      )
        next.set(sku.skuId, sku);
      else if (!value) next.delete(sku.skuId);
      return next;
    });
  const all = (value: boolean) =>
    setSelection((prev) => {
      const next = new Map(prev);
      for (const sku of eligible) {
        if (!value) next.delete(sku.skuId);
        else if (next.size < maximum) next.set(sku.skuId, sku);
      }
      return next;
    });
  return (
    <Modal
      open
      title={u("chooseTitle")}
      width="min(1040px, calc(100vw - 24px))"
      onCancel={onCancel}
      maskClosable={false}
      footer={
        <div className={styles.pickerFooter}>
          <div>
            <span className={styles.selectionCount}>
              {u("selected")} <strong>{selection.size}</strong>/{maximum}
            </span>
            {selection.size > 0 && (
              <Button type="link" size="small" onClick={() => setSelection(new Map())}>
                {u("clear")}
              </Button>
            )}
          </div>
          <div className="flex items-center justify-end gap-[8px]">
            <Button onClick={onCancel}>{t("cancel")}</Button>
            <Button
              type="primary"
              disabled={!selection.size}
              onClick={() => onAdd([...selection.values()])}
            >
              {u("addSelected")} ({selection.size})
            </Button>
          </div>
        </div>
      }
    >
      <p className={styles.help}>{u("chooseHint")}</p>
      <div className={styles.pickerGrid}>
        <section className={pickerPaneClass} aria-label={u("productList")}>
          <div className={styles.pickerHeader}>
            <h3>{u("productList")}</h3>
            <Input
              className="admin-search-control"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setProductPage(1);
              }}
              allowClear
              placeholder={u("searchProduct")}
              aria-label={u("searchProduct")}
              prefix={<MagnifyingGlassIcon className="size-4" />}
            />
          </div>
          <div className={styles.pickerList} aria-busy={productSearch.loading}>
            {productSearch.loading ? (
              <Skeleton active paragraph={{ rows: 5 }} />
            ) : productSearch.error ? (
              <Alert
                type="error"
                message={t("error")}
                action={
                  <Button size="small" onClick={() => setRetry((n) => n + 1)}>
                    {u("refresh")}
                  </Button>
                }
              />
            ) : !productSearch.data?.rows.length ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={u("noMatches")} />
            ) : (
              productSearch.data.rows.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  className={styles.productOption}
                  aria-pressed={p.id === product?.id}
                  onClick={() => {
                    setProduct(p);
                    setSkuPage(1);
                    setSkuQuery(
                      query.trim() &&
                        !p.name.toLowerCase().includes(query.trim().toLowerCase()) &&
                        String(p.id) !== query.trim()
                        ? query.trim()
                        : "",
                    );
                  }}
                >
                  <ProductThumbnail src={p.pictureUrl} />
                  <span className={styles.optionText}>
                    <strong title={p.name}>{p.name}</strong>
                    <small>
                      {p.skuCount} {u("variantList")}
                    </small>
                    {eligibilityForEvent(p, startsAt) !== "eligible" && (
                      <Tag color="default">
                        {u(
                          eligibilityKey[
                            eligibilityForEvent(p, startsAt) as keyof typeof eligibilityKey
                          ],
                        )}
                      </Tag>
                    )}
                  </span>
                  {product?.id === p.id && (
                    <CheckCircleIcon
                      className="size-5 shrink-0 text-[var(--action-text)]"
                      aria-hidden
                    />
                  )}
                </button>
              ))
            )}
          </div>
          <Paged
            page={productPage}
            more={!!productSearch.data?.hasMore}
            loading={productSearch.loading}
            onPage={setProductPage}
          />
        </section>
        <section className={pickerPaneClass} aria-label={u("variantList")}>
          <div className={styles.pickerHeader}>
            <h3 title={product?.name}>{product?.name ?? u("variantList")}</h3>
            <Input
              className="admin-search-control"
              value={skuQuery}
              onChange={(e) => {
                setSkuQuery(e.target.value);
                setSkuPage(1);
              }}
              allowClear
              disabled={!product}
              placeholder={u("searchSku")}
              aria-label={u("searchSku")}
              prefix={<MagnifyingGlassIcon className="size-4" />}
            />
          </div>
          <div className="border-b border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-[12px] py-[8px] text-[12px]">
            <Checkbox
              disabled={
                !eligible.length || skuSearch.loading || (!checked && selection.size >= maximum)
              }
              checked={!!eligible.length && checked === eligible.length}
              indeterminate={checked > 0 && checked < eligible.length}
              onChange={(e) => all(e.target.checked)}
            >
              {u("selectPage")}
            </Checkbox>
          </div>
          <div className={styles.pickerList} aria-busy={skuSearch.loading}>
            {!product ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={u("selectProduct")} />
            ) : skuSearch.loading ? (
              <Skeleton active paragraph={{ rows: 5 }} />
            ) : skuSearch.error ? (
              <Alert
                type="error"
                message={t("error")}
                action={
                  <Button size="small" onClick={() => setRetry((n) => n + 1)}>
                    {u("refresh")}
                  </Button>
                }
              />
            ) : !current.length ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={u("noMatches")} />
            ) : (
              current.map((s) => {
                const old = already.has(s.skuId),
                  chosen = selection.has(s.skuId),
                  allowed = eligibilityForEvent(s, startsAt) === "eligible";
                return (
                  <div key={s.skuId} className={styles.skuOption} data-selected={chosen || old}>
                    <Checkbox
                      checked={chosen || old}
                      disabled={old || !allowed || (!chosen && selection.size >= maximum)}
                      onChange={(e) => check(s, e.target.checked)}
                      aria-label={`${s.name} / ${s.skuName}`}
                    />
                    <ProductThumbnail src={s.pictureUrl} />
                    <div className={styles.optionText}>
                      <strong title={s.skuName}>{s.skuName}</strong>
                      <small>
                        {t("regular")}: {shopPrice(locale, s.price)} · {u("liveStock")}: {s.stocks}
                      </small>
                      <div>
                        {old ? (
                          <Tag>{u("already")}</Tag>
                        ) : !allowed ? (
                          <Tag color="error">
                            {u(
                              eligibilityKey[
                                eligibilityForEvent(s, startsAt) as keyof typeof eligibilityKey
                              ],
                            )}
                          </Tag>
                        ) : chosen ? (
                          <Tag color="success">{u("selected")}</Tag>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          <Paged
            page={skuPage}
            more={!!skuSearch.data?.hasMore}
            loading={!product || skuSearch.loading}
            onPage={setSkuPage}
          />
        </section>
      </div>
      <small className={styles.help}>{u("maxSelection")}</small>
    </Modal>
  );
}
