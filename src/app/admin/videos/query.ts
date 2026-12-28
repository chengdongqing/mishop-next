import { first, type Query } from "@/lib/query";

export const videoFilters = ["all", "enabled", "disabled"] as const;
export type VideoFilter = (typeof videoFilters)[number];
export type VideoView = { keyword: string; filter: VideoFilter };
export function parseVideoView(query: Query): { view: VideoView } {
  const filter = first(query.filter);
  return {
    view: {
      keyword: first(query.q)?.trim().slice(0, 100) ?? "",
      filter: filter === "enabled" || filter === "disabled" ? filter : "all",
    },
  };
}
export function videoListHref(view: VideoView) {
  const query = new URLSearchParams();
  if (view.keyword) query.set("q", view.keyword);
  if (view.filter !== "all") query.set("filter", view.filter);
  return "/admin/videos" + (query.size ? "?" + query : "");
}

export function videoError(
  t: ReturnType<typeof import("@/i18n/admin/client").useAdminT>,
  error: string,
) {
  switch (error) {
    case "video.changed":
      return t("ops.video.changed");
    case "video.invalid":
      return t("ops.video.invalid");
    case "请重新登录":
    case "没有内容管理权限":
      return t("ops.video.denied");
    default:
      return t("ops.save.unconfirmed");
  }
}
