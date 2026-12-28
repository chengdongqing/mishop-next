import { getLocale } from "next-intl/server";
import { Suspense } from "react";
import { EyeIcon, ArrowLeftIcon } from "@heroicons/react/24/outline";
import { Bar } from "@/components/admin/admin-skeleton";
import { RouteSegmentedControl } from "@/components/ui/segmented-control";
import { RouteLoadingScope } from "@/components/ui/pagination/route-loading";
import { AdminRouteRefreshButton } from "@/components/admin/collection-controls";
import { CollectionRows } from "@/components/admin/collection-loading";
import { collectionListClasses } from "@/components/admin/collection-view-styles";
import AdminPageHeader from "@/components/admin/page-header";
import { AdminRowAction, AdminRowActions } from "@/components/admin/row-actions";
import { RoutePagination } from "@/components/ui/pagination";
import { getAdminT } from "@/i18n/admin/server";
import Link from "next/link";
import {
  readAdminReviewGroups,
  readAdminReviews,
  type ReviewSearch,
} from "@/modules/admin/reviews";
import type { Query } from "@/lib/query";
import { reviewUrl, reviewView } from "./query";
import { ReviewSearchBar, ModerateReview } from "./controls";
import PreviewThumbnails from "../preview-thumbnails";
import ProductThumbnail from "../products/thumbnail";

export const metadata = { title: "评价管理 · 商城管理", robots: { index: false, follow: false } };
type T = Awaited<ReturnType<typeof getAdminT>>;
type ReviewData = ReturnType<typeof readAdminReviews>;
type GroupData = ReturnType<typeof readAdminReviewGroups>;
type Props = { view: ReviewSearch; t: T; loading?: boolean };
const clearGroup = (view: ReviewSearch): ReviewSearch => ({
  ...view,
  productId: undefined,
  orderId: undefined,
});

export default async function ReviewsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const t = await getAdminT();
  const { page, view } = reviewView(await searchParams);
  const drill = Boolean(view.productId || view.orderId);
  const result = drill ? readAdminReviews(page, view) : readAdminReviewGroups(page, view);
  const key = reviewUrl(page, view);
  const tabs = [
    { label: t("ops.review.all"), value: undefined },
    { label: t("ops.review.visible"), value: true },
    { label: t("ops.review.hidden"), value: false },
  ];
  return (
    <div className="min-w-0">
      <AdminPageHeader
        variant="workspace"
        title={t("nav.reviews")}
        actions={
          drill && (
            <Link
              href={reviewUrl(1, clearGroup(view))}
              scroll={false}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--glass-soft,var(--color-bg-secondary))] px-4 text-sm"
            >
              <ArrowLeftIcon className="size-4 rtl:rotate-180" />
              {t("ops.review.backGroups")}
            </Link>
          )
        }
      />
      <RouteLoadingScope>
        <section data-admin-collection-surface className="min-w-0">
          <div data-admin-collection-toolbar className="p-5 space-y-3 border-b border-neutral-200">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-auto">
                <ReviewSearchBar view={view} />
              </div>
              <AdminRouteRefreshButton />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 overflow-x-auto pb-1">
              <RouteSegmentedControl
                label={t("ops.review.group")}
                value={view.group ?? "product"}
                options={[
                  {
                    value: "product",
                    label: t("ops.review.byProduct"),
                    href: reviewUrl(1, { ...clearGroup(view), group: "product" }),
                  },
                  {
                    value: "order",
                    label: t("ops.review.byOrder"),
                    href: reviewUrl(1, { ...clearGroup(view), group: "order" }),
                  },
                ]}
              />
              <RouteSegmentedControl
                label={t("ops.review.state")}
                value={String(view.visible ?? "all")}
                options={tabs.map(({ label, value }) => ({
                  value: String(value ?? "all"),
                  href: reviewUrl(1, { ...view, visible: value }),
                  label: (
                    <span className="inline-flex items-center gap-2 whitespace-nowrap">
                      {label}{" "}
                      <span className="min-w-5 text-xs tabular-nums">
                        <Suspense fallback={<Bar width="20px" height={12} />}>
                          <Count result={result} value={value} />
                        </Suspense>
                      </span>
                    </span>
                  ),
                }))}
              />
            </div>
          </div>
          <div data-admin-collection-view="list">
            <Suspense
              key={key}
              fallback={
                drill ? (
                  <ReviewTable view={view} t={t} loading />
                ) : (
                  <GroupTable view={view} t={t} loading />
                )
              }
            >
              {drill ? (
                <ReviewResults result={result as ReviewData} view={view} t={t} />
              ) : (
                <GroupResults result={result as GroupData} view={view} t={t} />
              )}
            </Suspense>
          </div>
        </section>
      </RouteLoadingScope>
    </div>
  );
}
async function Count({ result, value }: { result: ReviewData | GroupData; value?: boolean }) {
  const { counts } = await result;
  return value === undefined
    ? counts.reduce((sum, c) => sum + c.total, 0)
    : (counts.find((c) => c.visible === value)?.total ?? 0);
}
function DateText({ date, locale }: { date: Date | null | undefined; locale: string }) {
  return date
    ? new Date(date).toLocaleString(locale, {
        timeZone: "Asia/Shanghai",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
}
function GroupTable({
  view,
  t,
  loading = false,
  data,
  locale = "zh-CN",
}: Props & { data?: Awaited<GroupData>; locale?: string }) {
  const order = view.group === "order",
    rows = data?.rows ?? [];
  return (
    <div className="overflow-x-auto">
      <table className={collectionListClasses.table + " min-w-[850px]"}>
        <thead className={collectionListClasses.heading}>
          <tr>
            <th scope="col" className="p-4 text-start">
              {t(order ? "ops.review.order" : "ops.review.product")}
            </th>
            <th scope="col" className="w-16">
              {t("ops.review.count")}
            </th>
            <th scope="col" className="w-20">
              {t("ops.review.average")}
            </th>
            <th scope="col" className="w-16">
              {t("ops.review.positive")}
            </th>
            <th scope="col" className="w-16">
              {t("ops.review.neutral")}
            </th>
            <th scope="col" className="w-16">
              {t("ops.review.lowRatings")}
            </th>
            <th scope="col" className="w-16">
              {t("ops.review.positiveRate")}
            </th>
            <th scope="col" className="w-16">
              {t("ops.review.hidden")}
            </th>
            <th scope="col" className="w-32">
              {t("ops.review.latest")}
            </th>
            <th scope="col" className="w-16">
              {t("common.actions")}
            </th>
          </tr>
        </thead>
        <CollectionRows loading={loading} columns={10} count={loading ? 6 : rows.length}>
          {rows.map((row) => {
            const href = reviewUrl(1, {
              ...view,
              productId: order ? undefined : row.id,
              orderId: order ? row.id : undefined,
            });
            return (
              <tr key={row.id}>
                <th scope="row" className="p-4 text-start font-normal">
                  <Link
                    href={href}
                    scroll={false}
                    className="flex items-center gap-3 hover:text-primary"
                  >
                    {!order && <ProductThumbnail src={row.pictureUrl} />}
                    <div className="min-w-0 break-words">
                      <p className="font-semibold">
                        {order
                          ? t("ops.review.orderPrefix") + row.id
                          : (row.productName ?? t("ops.product.prefix") + row.id)}
                      </p>
                      {order && (
                        <p className="mt-1 text-xs text-neutral-500">
                          {t("ops.review.productCount")} {row.productCount}
                        </p>
                      )}
                    </div>
                  </Link>
                </th>
                <td className="font-medium">{row.total}</td>
                <td>
                  <span className="font-semibold text-[var(--action-text)]">
                    ★ {row.average.toFixed(1)}
                  </span>
                </td>
                <td className={row.positive ? "font-medium" : "text-neutral-500"}>
                  {row.positive}
                </td>
                <td>{row.neutral}</td>
                <td className={row.low ? "font-medium text-red-600" : "text-neutral-500"}>
                  {row.low}
                </td>
                <td className="font-medium">
                  {new Intl.NumberFormat(locale, {
                    style: "percent",
                    maximumFractionDigits: 1,
                  }).format(row.total ? row.positive / row.total : 0)}
                </td>
                <td>{row.hidden}</td>
                <td className="text-xs text-neutral-500">
                  <DateText locale={locale} date={row.latest} />
                </td>
                <td>
                  <AdminRowActions>
                    <AdminRowAction
                      label={t("ops.review.details")}
                      href={href}
                      icon={<EyeIcon className="size-5" />}
                    />
                  </AdminRowActions>
                </td>
              </tr>
            );
          })}
          {!loading && !rows.length && (
            <tr>
              <td colSpan={10} className="py-16 text-center text-sm text-neutral-500">
                {t("ops.review.empty")}
              </td>
            </tr>
          )}
        </CollectionRows>
      </table>
    </div>
  );
}
async function GroupResults({ result, view, t }: { result: GroupData; view: ReviewSearch; t: T }) {
  const [data, locale] = await Promise.all([result, getLocale()]);
  return (
    <>
      <GroupTable data={data} view={view} t={t} locale={locale} />
      <div className={collectionListClasses.pagination}>
        <RoutePagination
          compact
          showTotal
          current={data.current}
          total={data.total}
          pageSize={data.size}
          href={reviewUrl(2, view)}
        />
      </div>
    </>
  );
}
function ReviewTable({
  view,
  t,
  loading = false,
  data,
  locale = "zh-CN",
}: Props & { data?: Awaited<ReviewData>; locale?: string }) {
  const rows = data?.rows ?? [],
    order = view.group === "order";
  return (
    <div className="overflow-x-auto">
      <table className={collectionListClasses.table + " min-w-[760px]"}>
        <thead className={collectionListClasses.heading}>
          <tr>
            <th scope="col" className="p-4 text-start">
              {t("ops.review.content")}
            </th>
            <th scope="col" className="w-28">
              {t("ops.review.rating")}
            </th>
            <th scope="col" className="w-28">
              {t("ops.review.state")}
            </th>
            <th scope="col" className="w-32">
              {t("common.actions")}
            </th>
          </tr>
        </thead>
        <CollectionRows loading={loading} columns={4} count={loading ? 6 : rows.length}>
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row" className="p-4 text-start font-normal">
                <div className="min-w-0 space-y-2">
                  {order && (
                    <div className="flex items-center gap-3">
                      <ProductThumbnail src={row.pictureUrl} />
                      <Link
                        target="_blank"
                        rel="noopener noreferrer"
                        href={`/products/${row.productId}/reviews`}
                        className="font-semibold hover:text-primary"
                      >
                        {row.productName ?? t("ops.product.prefix") + row.productId}
                      </Link>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500">
                    <span className="font-medium text-[var(--admin-text,#333)]">
                      {row.author.name}
                    </span>
                    <span>#{row.id}</span>
                    {data?.canReadOrders ? (
                      <Link
                        className="hover:underline"
                        href={`/admin/orders/${row.orderId}`}
                        scroll={false}
                      >
                        {t("ops.review.orderPrefix") + row.orderId}
                      </Link>
                    ) : (
                      <span>{t("ops.review.orderPrefix") + row.orderId}</span>
                    )}
                    <DateText date={row.createdAt} locale={locale} />
                  </div>
                  <p className="whitespace-pre-wrap wrap-anywhere text-sm">
                    {row.content || t("ops.review.noText")}
                  </p>
                  {!!row.photoUrls.length && (
                    <PreviewThumbnails
                      label={t("ops.review.prefix") + row.id}
                      urls={row.photoUrls}
                    />
                  )}
                  {!!data?.events[row.id]?.length && (
                    <details className="rounded-lg bg-[var(--glass-soft,var(--color-bg-secondary))] p-3 text-xs">
                      <summary className="cursor-pointer text-neutral-500">
                        {t("ops.review.history", { n: data.events[row.id]?.length ?? 0 })}
                      </summary>
                      {data.events[row.id]?.map((e) => (
                        <p key={e.id} className="mt-2 wrap-anywhere">
                          {e.visible ? t("ops.review.restore") : t("ops.review.hide")} · {e.reason}{" "}
                          · {t("header.admin")} #{e.actorId} ·{" "}
                          <DateText locale={locale} date={e.createdAt} />
                        </p>
                      ))}
                    </details>
                  )}
                </div>
              </th>
              <td className="text-[var(--action-text)]">
                <span aria-label={t("ops.review.stars", { n: row.rating })}>
                  {"★".repeat(Math.min(5, Math.max(0, row.rating)))}
                  <span className="text-neutral-300">
                    {"☆".repeat(Math.max(0, Math.min(5, 5 - row.rating)))}
                  </span>
                </span>
              </td>
              <td className="text-xs text-neutral-500">
                {row.visible ? t("ops.review.visible") : t("ops.review.hidden")}
              </td>
              <td>
                <ModerateReview id={row.id} visible={row.visible} />
              </td>
            </tr>
          ))}
          {!loading && !rows.length && (
            <tr>
              <td colSpan={4} className="py-16 text-center text-sm text-neutral-500">
                {t("ops.review.empty")}
              </td>
            </tr>
          )}
        </CollectionRows>
      </table>
    </div>
  );
}
async function ReviewResults({
  result,
  view,
  t,
}: {
  result: ReviewData;
  view: ReviewSearch;
  t: T;
}) {
  const [data, locale] = await Promise.all([result, getLocale()]);
  const first = data.rows[0];
  return (
    <>
      <div className="mb-3 flex items-center gap-3 rounded-2xl border border-[var(--admin-border,#e5e5e5)] bg-[var(--admin-surface,#fff)] p-4">
        {view.productId && first && <ProductThumbnail src={first.pictureUrl} />}
        <div className="min-w-0">
          <h2 className="font-semibold wrap-anywhere">
            {view.productId
              ? (first?.productName ?? t("ops.product.prefix") + view.productId)
              : t("ops.review.orderPrefix") + view.orderId}
          </h2>
          <p className="mt-1 text-xs text-neutral-500">
            {t("ops.review.count")} {data.total}
          </p>
        </div>
      </div>
      <ReviewTable data={data} view={view} t={t} locale={locale} />
      <div className={collectionListClasses.pagination}>
        <RoutePagination
          compact
          showTotal
          current={data.current}
          total={data.total}
          pageSize={data.size}
          href={reviewUrl(2, view)}
        />
      </div>
    </>
  );
}
