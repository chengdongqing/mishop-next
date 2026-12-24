import Link from "next/link";
import { readAdminVideos } from "@/modules/admin/content";
import type { videos } from "@/lib/schema";
import ContentEdit, { type Field } from "../home/content-edit";
import ProductThumbnail from "../products/thumbnail";
export const metadata = { title: "视频管理 · 商城管理", robots: { index: false, follow: false } };
type Video = typeof videos.$inferSelect;
const fields = (video?: Video): Field[] => [
  { name: "title", label: "视频标题", value: video?.title, required: true },
  {
    name: "coverUrl",
    media: "image",
    label: "封面图片地址",
    value: video?.coverUrl,
    required: true,
  },
  {
    name: "videoUrl",
    media: "video",
    label: "视频播放地址",
    value: video?.videoUrl,
    required: true,
  },
  { name: "description", label: "视频说明", type: "textarea", value: video?.description ?? "" },
  { name: "sortNo", label: "排序（数字越小越靠前）", type: "number", value: video?.sortNo ?? 0 },
  { name: "enabled", label: "前台展示", type: "check", value: video?.enabled ?? true },
];
export default async function VideosManager() {
  const rows = await readAdminVideos();
  return (
    <section className="space-y-5">
      <header className="rounded-2xl border border-orange-100 bg-gradient-to-br from-white to-orange-50 p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="mb-2 text-xs font-semibold tracking-wider text-[var(--action-text)]">
              内容运营 / 视频管理
            </p>
            <h1 className="text-3xl font-semibold tracking-tight">视频管理</h1>
            <p className="mt-2 text-sm text-neutral-600">编辑封面、标题、视频地址与展示顺序。</p>
          </div>
          <Link
            href="/videos"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-neutral-200 bg-white px-4 py-2 text-sm hover:bg-neutral-50"
          >
            预览视频页 ↗
          </Link>
        </div>
      </header>
      <div className="grid grid-cols-3 gap-3">
        {[
          ["全部视频", rows.length],
          ["已启用", rows.filter((v) => v.enabled).length],
          ["已停用", rows.filter((v) => !v.enabled).length],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-neutral-500">{label}</p>
            <p className="mt-2 text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </div>
      <section className="rounded-xl border border-neutral-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-neutral-200 p-5">
          <h2 className="font-semibold">视频资源</h2>
          <ContentEdit label="新增视频" kind="video" fields={fields()} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-center text-sm">
            <thead className="bg-neutral-50 text-xs text-neutral-600">
              <tr>
                <th className="p-4 text-left">视频信息</th>
                <th>排序</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((video) => (
                <tr key={video.id} className="border-t border-neutral-100 hover:bg-neutral-50">
                  <td className="max-w-72 p-4 text-left">
                    <div className="flex items-center gap-3">
                      <ProductThumbnail src={video.coverUrl} />
                      <div className="min-w-0">
                        <p className="font-medium">{video.title}</p>
                        <p className="mt-1 text-xs text-neutral-500 line-clamp-2">
                          {video.description || "暂无说明"}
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
                      {video.enabled ? "已启用" : "已停用"}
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
        {!rows.length && <p className="p-12 text-center text-sm text-neutral-500">暂无视频</p>}
      </section>
      <p className="text-xs text-neutral-500">
        首页展示启用且排序最前的四个视频；视频页只展示已启用的资源。
      </p>
    </section>
  );
}
