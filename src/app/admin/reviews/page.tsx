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
  const { page, view } = reviewView(await searchParams),
    { rows, events, counts, total, current, size } = await readAdminReviews(page, view);
  const tabs = [
    { label: t("ops.review.all"), value: undefined },
    { label: t("ops.review.visible"), value: true },
    { label: t("ops.review.hidden"), value: false },
  ];
  return (
    <div className="space-y-5">
      <header className="rounded-2xl border admin-page-hero p-6">
        <p className="text-xs text-[var(--action-text)] mb-2 font-semibold">
          {t("ops.review.crumb")}
        </p>
        <h1 className="text-3xl font-semibold">{t("nav.reviews")}</h1>
        <p className="text-sm text-neutral-600 mt-2">{t("ops.review.info")}</p>
      </header>
      <section className="rounded-xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
        <div className="p-5 border-b border-neutral-200 space-y-4">
          <nav className="flex gap-2" aria-label={t("ops.review.state")}>
            {tabs.map((tab) => (
              <Link
                key={tab.label}
                href={reviewUrl(1, { ...view, visible: tab.value })}
                scroll={false}
                aria-current={tab.value === view.visible ? "page" : undefined}
                className={
                  "px-3 py-2 rounded-lg text-sm " +
                  (tab.value === view.visible
                    ? "bg-orange-50 text-orange-800 font-semibold"
                    : "text-neutral-600 hover:bg-neutral-100")
                }
              >
                {tab.label}{" "}
                <span className="text-xs tabular-nums">
                  {tab.value === undefined
                    ? counts.reduce((sum, c) => sum + c.total, 0)
                    : (counts.find((c) => c.visible === tab.value)?.total ?? 0)}
                </span>
              </Link>
            ))}
          </nav>
          <ReviewSearchBar view={view} />
        </div>
        {!rows.length && (
          <p className="py-12 text-center text-neutral-500">{t("ops.review.empty")}</p>
        )}
        {rows.map((row) => (
          <article key={row.id} className="p-5 border-b border-neutral-100 space-y-3">
            <div className="flex justify-between gap-3">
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
                  {row.createdAt?.toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" }) ?? "—"}
                </p>
              </div>
              <div className="text-end">
                <p
                  className="text-orange-600"
                  aria-label={t("ops.review.stars", { n: row.rating })}
                >
                  {"★".repeat(Math.min(5, Math.max(0, row.rating)))}
                  <span className="text-neutral-300">
                    {"☆".repeat(Math.max(0, 5 - row.rating))}
                  </span>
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
                    管理员 #{e.actorId} ·{" "}
                    {e.createdAt?.toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })}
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
      </section>
    </div>
  );
}
