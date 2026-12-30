import { Suspense } from "react";
import { Bar } from "@/components/admin/admin-skeleton";
import { getAdminT } from "@/i18n/admin/server";
import { notFound } from "next/navigation";
import { DetailReturnLink } from "@/components/ui/list-detail-flow";
import { getEditor } from "@/modules/admin/editor";
import { readProductAudit } from "@/modules/admin/product-audit";
import { getLocale } from "next-intl/server";
import { dateLabel } from "../../orders/presentation";
import EditorSession from "./editor-session";
import { ProductThumbnailLoading } from "../thumbnail";
import { catalogReturnUrl } from "../query";

export async function generateMetadata() {
  const t = await getAdminT();
  return { title: t("catalog.productDetailsTitle"), robots: { index: false, follow: false } };
}
export default async function ProductAdmin({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ from?: string | string[] }>;
}) {
  const t = await getAdminT();

  const [{ id }, source] = await Promise.all([params, searchParams]);
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) notFound();
  return (
    <section className="min-w-0">
      <div className="mb-6 flex items-center justify-between">
        <DetailReturnLink
          href={catalogReturnUrl(id, source?.from)}
          className="text-sm font-medium text-[var(--action-text)] hover:underline"
        >
          {t("catalog.backProductsArrow")}
        </DetailReturnLink>
        <span className="text-sm text-neutral-500">{t("catalog.productId", { n: id })}</span>
      </div>
      <Suspense
        key={id}
        fallback={
          <div aria-busy="true">
            <div className="flex min-h-[36px] items-center">
              <h1 className="text-2xl font-semibold">{t("catalog.productDetails")}</h1>
            </div>
            <div className="mt-1.5 h-[21px]">
              <Bar width="45%" />
            </div>
            <div className={auditClass}>
              {(
                ["catalog.createdTime", "catalog.publishedTime", "catalog.unpublishedTime"] as const
              ).map((k) => (
                <div key={k} className="grid gap-1 text-xs text-[var(--admin-muted)]">
                  {t(k)}
                  <Bar height={20} />
                  <Bar height={14} />
                </div>
              ))}
            </div>
            <section
              className={
                fieldsClass +
                " mt-6 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-6"
              }
            >
              <ProductThumbnailLoading
                productId={Number(id)}
                fallback={<Bar width="56px" height={56} />}
              />
              <div className="grid w-full min-w-0 flex-1 gap-4 sm:grid-cols-2">
                {(
                  ["catalog.productName", "catalog.category", "catalog.mainImageAddress"] as const
                ).map((k) => (
                  <div key={k} className="grid gap-1.5 text-sm">
                    {t(k)}
                    <Bar width="100%" height={40} />
                  </div>
                ))}
              </div>
            </section>
          </div>
        }
      >
        <Details id={id} />
      </Suspense>
    </section>
  );
}
const auditClass =
  "mt-4 grid gap-3 rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4 sm:grid-cols-3";
const fieldsClass = "flex flex-col items-start gap-4 sm:flex-row sm:gap-8";
async function Details({ id }: { id: string }) {
  const [t, locale] = await Promise.all([getAdminT(), getLocale()]);
  const model = await getEditor(Number(id));
  const audit = await readProductAudit(Number(id));
  const actor = (value: { actorId: number; actorName: string | null } | null) =>
    value ? value.actorName || "#" + value.actorId : "—";
  const entries = [
    [t("catalog.createdTime"), dateLabel(audit.createdAt, locale), actor(audit.creator)],
    [t("catalog.publishedTime"), dateLabel(audit.published?.time, locale), actor(audit.published)],
    [
      t("catalog.unpublishedTime"),
      dateLabel(audit.unpublished?.time, locale),
      actor(audit.unpublished),
    ],
  ];
  return (
    <>
      <EditorSession
        key={model.snapshot.id}
        model={model}
        audit={
          <dl className={auditClass}>
            {entries.map(([label, time, name]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-[var(--admin-muted)]">{label}</dt>
                <dd className="mt-1 text-sm font-medium tabular-nums">{time}</dd>
                <dd className="mt-0.5 truncate text-xs text-[var(--admin-muted)]" title={name}>
                  {name}
                </dd>
              </div>
            ))}
          </dl>
        }
      />
    </>
  );
}
