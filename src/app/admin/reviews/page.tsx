import { getLocale } from "next-intl/server";
import { Suspense } from "react";
import { Bar } from "@/components/admin/admin-skeleton";
import { RouteSegmentedControl } from "@/components/ui/segmented-control";
import { RouteLoadingScope } from "@/components/ui/pagination/route-loading";
import { AdminRouteRefreshButton } from "@/components/admin/collection-controls";
import { CollectionRecords } from "@/components/admin/collection-loading";
import { RoutePagination } from "@/components/ui/pagination";
import { getAdminT } from "@/i18n/admin/server";
import Link from "next/link";
import { readAdminReviews } from "@/modules/admin/reviews";
import type { Query } from "@/lib/query";
import { reviewUrl, reviewView } from "./query";
import { ReviewSearchBar, ModerateReview } from "./controls";
import PreviewThumbnails from "../preview-thumbnails";

export const metadata = { title: "评价管理 · 商城管理", robots: { index: false, follow: false } };
export default async function ReviewsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const t = await getAdminT();
  const { page, view } = reviewView(await searchParams);
  const result = readAdminReviews(page, view);
  const key = reviewUrl(page, view);
  const tabs = [
    { label: t("ops.review.all"), value: undefined },
    { label: t("ops.review.visible"), value: true },
    { label: t("ops.review.hidden"), value: false },
  ];
  return (
    <div className="space-y-5">
      <header className="rounded-2xl border admin-page-hero p-6">
        <h1 className="text-3xl font-semibold">{t("nav.reviews")}</h1>
        <p className="text-sm text-neutral-600 mt-2">{t("ops.review.info")}</p>
      </header>
      <RouteLoadingScope>
        <section
          data-admin-collection-surface
          className="min-w-0 rounded-xl border border-neutral-200 bg-white shadow-sm"
        >
          <div data-admin-collection-toolbar className="p-5 space-y-3 border-b border-neutral-200">
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-auto">
                <ReviewSearchBar view={view} />
              </div>
              <AdminRouteRefreshButton />
            </div>
            <div className="overflow-x-auto pb-1">
              <RouteSegmentedControl
                className="max-w-none!"
                label={t("ops.review.state")}
                value={String(view.visible ?? "all")}
                options={tabs.map(({ label, value }) => ({
                  value: String(value ?? "all"),
                  href: reviewUrl(1, { ...view, visible: value }),
                  label: (
                    <span className="inline-flex items-center gap-2 whitespace-nowrap">
                      {label}
                      <span className="min-w-5 text-xs tabular-nums">
                        <Suspense key={key} fallback={<Bar width="20px" height={12} />}>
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
            <Suspense key={key} fallback={<CollectionRecords />}>
              <Results result={result} view={view} />
            </Suspense>
          </div>
        </section>
      </RouteLoadingScope>
    </div>
  );
}
type Data = { result: ReturnType<typeof readAdminReviews> };
async function Count({ result, value }: Data & { value?: boolean }) {
  const { counts } = await result;
  return value === undefined
    ? counts.reduce((sum, c) => sum + c.total, 0)
    : (counts.find((c) => c.visible === value)?.total ?? 0);
}
async function Results({ result, view }: Data & { view: ReturnType<typeof reviewView>["view"] }) {
  const [{ rows, events, total, current, size }, t, locale] = await Promise.all([
    result,
    getAdminT(),
    getLocale(),
  ]);
  return (
    <>
      {!rows.length && (
        <p className="py-12 text-center text-neutral-500">{t("ops.review.empty")}</p>
      )}
      {rows.map((row) => (
        <article key={row.id} className="p-5 border-b border-neutral-100 space-y-3">
          <div className="flex flex-wrap justify-between gap-3">
            <div>
              <Link
                href={`/products/${row.productId}/reviews`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium hover:text-primary underline"
              >
                {row.productName ?? t("ops.product.prefix") + row.productId}
              </Link>
              <p className="mt-1 text-xs text-neutral-500">
                {row.author.name} · #{row.id} ·{" "}
                {row.createdAt?.toLocaleString(locale, { timeZone: "Asia/Shanghai" }) ?? "—"}
              </p>
            </div>
            <div className="text-end">
              <p
                className="text-[var(--action-text)]"
                aria-label={t("ops.review.stars", { n: row.rating })}
              >
                {"★".repeat(Math.min(5, Math.max(0, row.rating)))}
                <span className="text-neutral-300">{"☆".repeat(Math.max(0, 5 - row.rating))}</span>
              </p>
              <p className="text-xs text-neutral-500">
                {row.visible ? t("ops.review.visible") : t("ops.review.hidden")}
              </p>
            </div>
          </div>
          <p className="whitespace-pre-wrap break-words text-sm text-neutral-700">
            {row.content || t("ops.review.noText")}
          </p>
          {!!row.photoUrls.length && (
            <PreviewThumbnails label={t("ops.review.prefix") + row.id} urls={row.photoUrls} />
          )}
          {!!events[row.id]?.length && (
            <details className="p-3 rounded-lg bg-neutral-50 text-sm">
              <summary className="cursor-pointer text-neutral-600">
                {t("ops.review.history", { n: events[row.id]?.length ?? 0 })}
              </summary>
              {events[row.id]?.map((e) => (
                <p key={e.id} className="my-2 text-neutral-600">
                  {e.visible ? t("ops.review.restore") : t("ops.review.hide")} · {e.reason} ·
                  {t("header.admin")} #{e.actorId} ·{" "}
                  {e.createdAt?.toLocaleString(locale, { timeZone: "Asia/Shanghai" })}
                </p>
              ))}
            </details>
          )}
          <ModerateReview id={row.id} visible={row.visible} />
        </article>
      ))}
      <div className="p-4 flex justify-end">
        <RoutePagination
          compact
          showTotal
          current={current}
          total={total}
          pageSize={size}
          href={reviewUrl(2, view)}
        />
      </div>
    </>
  );
}
