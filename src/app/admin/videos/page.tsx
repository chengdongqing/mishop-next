import { getAdminT } from "@/i18n/admin/server";
import Link from "next/link";
import { readAdminVideos } from "@/modules/admin/content";
import type { videos } from "@/lib/schema";
import ContentEdit, { type Field } from "../home/content-edit";
import ProductThumbnail from "../products/thumbnail";
export const metadata = { title: "视频管理 · 商城管理", robots: { index: false, follow: false } };
type Video = typeof videos.$inferSelect;
export default async function VideosManager() {
  const t = await getAdminT();
  const fields = (video?: Video): Field[] => [
    { name: "title", label: t("ops.video.title"), value: video?.title, required: true },
    {
      name: "coverUrl",
      media: "image",
      label: t("ops.video.cover"),
      value: video?.coverUrl,
      required: true,
    },
    {
      name: "videoUrl",
      media: "video",
      label: t("ops.video.url"),
      value: video?.videoUrl,
      required: true,
    },
    {
      name: "description",
      label: t("ops.video.description"),
      type: "textarea",
      value: video?.description ?? "",
    },
    { name: "sortNo", label: t("ops.sort.lower"), type: "number", value: video?.sortNo ?? 0 },
    {
      name: "enabled",
      label: t("ops.visible.store"),
      type: "check",
      value: video?.enabled ?? true,
    },
  ];

  const rows = await readAdminVideos();
  return (
    <section className="space-y-5">
      <header className="rounded-2xl border admin-page-hero p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="mb-2 text-xs font-semibold tracking-wider text-[var(--action-text)]">
              {t("ops.video.crumb")}
            </p>
            <h1 className="text-3xl font-semibold tracking-tight">{t("nav.videos")}</h1>
            <p className="mt-2 text-sm text-neutral-600">{t("ops.video.info")}</p>
          </div>
          <Link
            href="/videos"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-neutral-200 bg-white px-4 py-2 text-sm hover:bg-neutral-50"
          >
            {t("ops.video.preview")}
          </Link>
        </div>
      </header>
      <div className="grid grid-cols-3 gap-3">
        {[
          [t("ops.video.all"), rows.length],
          [t("ops.enabled"), rows.filter((v) => v.enabled).length],
          [t("ops.disabled"), rows.filter((v) => !v.enabled).length],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-neutral-500">{label}</p>
            <p className="mt-2 text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </div>
      <section className="rounded-xl border border-neutral-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-neutral-200 p-5">
          <h2 className="font-semibold">{t("ops.video.resources")}</h2>
          <ContentEdit label={t("ops.video.add")} kind="video" fields={fields()} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-center text-sm">
            <thead className="bg-neutral-50 text-xs text-neutral-600">
              <tr>
                <th className="p-4 text-start">{t("ops.video.details")}</th>
                <th>{t("ops.sort")}</th>
                <th>{t("common.status")}</th>
                <th>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((video) => (
                <tr key={video.id} className="border-t border-neutral-100 hover:bg-neutral-50">
                  <td className="max-w-72 p-4 text-start">
                    <div className="flex items-center gap-3">
                      <ProductThumbnail src={video.coverUrl} />
                      <div className="min-w-0">
                        <p className="font-medium">{video.title}</p>
                        <p className="mt-1 text-xs text-neutral-500 line-clamp-2">
                          {video.description || t("ops.description.empty")}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td>{video.sortNo}</td>
                  <td>
                    <span
                      className={
                        "rounded-full px-2 py-1 text-xs " +
                        (video.enabled
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-neutral-100 text-neutral-500")
                      }
                    >
                      {video.enabled ? t("ops.enabled") : t("ops.disabled")}
                    </span>
                  </td>
                  <td>
                    <ContentEdit kind="video" id={video.id} fields={fields(video)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <p className="p-12 text-center text-sm text-neutral-500">{t("ops.video.empty")}</p>
        )}
      </section>
      <p className="text-xs text-neutral-500">{t("ops.video.rule")}</p>
    </section>
  );
}
