import Link from "next/link";
import { readAdminReviews } from "@/modules/admin/reviews";
import type { Query } from "@/lib/query";
import { reviewUrl, reviewView } from "./query";
import { ReviewSearchBar, ReviewPager, ModerateReview } from "./controls";
import PreviewThumbnails from "../preview-thumbnails";

export const metadata = { title: "评价管理 · 商城管理", robots: { index: false, follow: false } };
export default async function ReviewsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const { page, view } = reviewView(await searchParams),
    { rows, events, counts, total, current, size } = await readAdminReviews(page, view);
  const tabs = [
    { label: "全部评价", value: undefined },
    { label: "正常展示", value: true },
    { label: "已隐藏", value: false },
  ];
  return (
    <div className="space-y-5">
      <header className="rounded-2xl border border-orange-100 bg-gradient-to-br from-white to-orange-50 p-6">
        <p className="text-xs text-[var(--action-text)] mb-2 font-semibold">客户与内容</p>
        <h1 className="text-3xl font-semibold">评价管理</h1>
        <p className="text-sm text-neutral-600 mt-2">
          审核违规内容，保留原始评价及操作记录。正常差评同样应当展示。
        </p>
      </header>
      <section className="rounded-xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
        <div className="p-5 border-b border-neutral-200 space-y-4">
          <nav className="flex gap-2" aria-label="评价展示状态">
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
        {!rows.length && <p className="py-12 text-center text-neutral-500">暂无符合条件的评价。</p>}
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
                  {row.productName ?? "商品 #" + row.productId}
                </Link>
                <p className="mt-1 text-xs text-neutral-500">
                  {row.author.name} · #{row.id} ·{" "}
                  {row.createdAt?.toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" }) ?? "—"}
                </p>
              </div>
              <div className="text-right">
                <p className="text-orange-600" aria-label={`${row.rating} 星`}>
                  {"★".repeat(Math.min(5, Math.max(0, row.rating)))}
                  <span className="text-neutral-300">
                    {"☆".repeat(Math.max(0, 5 - row.rating))}
                  </span>
                </p>
                <p className="text-xs text-neutral-500">{row.visible ? "正常展示" : "已隐藏"}</p>
              </div>
            </div>
            <p className="whitespace-pre-wrap break-words text-sm text-neutral-700">
              {row.content || "未填写文字评价"}
            </p>
            {!!row.photoUrls.length && (
              <PreviewThumbnails label={"评价 #" + row.id} urls={row.photoUrls} />
            )}
            {!!events[row.id]?.length && (
              <details className="p-3 rounded-lg bg-neutral-50 text-sm">
                <summary className="cursor-pointer text-neutral-600">
                  审核历史（{events[row.id]?.length}）
                </summary>
                {events[row.id]?.map((e) => (
                  <p key={e.id} className="my-2 text-neutral-600">
                    {e.visible ? "恢复展示" : "隐藏"} · {e.reason} · 管理员 #{e.actorId} ·{" "}
                    {e.createdAt?.toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })}
                  </p>
                ))}
              </details>
            )}
            <ModerateReview id={row.id} visible={row.visible} />
          </article>
        ))}
        <div className="p-4 flex justify-end">
          <ReviewPager current={current} total={total} size={size} view={view} />
        </div>
      </section>
    </div>
  );
}
