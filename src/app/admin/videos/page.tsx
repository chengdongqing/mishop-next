import { Suspense } from "react";
import { CollectionRecords } from "@/components/admin/collection-loading";
import { RouteLoadingScope } from "@/components/ui/pagination/route-loading";
import { readAdminVideos } from "@/modules/admin/content";
import type { Query } from "@/lib/query";
import { parseVideoView } from "./query";
import VideoList from "./video-list";

export const metadata = { title: "视频管理 · 商城管理", robots: { index: false, follow: false } };

export default async function VideosManager({ searchParams }: { searchParams: Promise<Query> }) {
  const params = parseVideoView(await searchParams);
  return (
    <RouteLoadingScope>
      <Suspense fallback={<CollectionRecords />}>
        <Loaded {...params} />
      </Suspense>
    </RouteLoadingScope>
  );
}

async function Loaded(params: ReturnType<typeof parseVideoView>) {
  const rows = await readAdminVideos();
  return (
    <VideoList
      {...params}
      videos={rows.map(
        ({ id, title, description, videoUrl, coverUrl, sortNo, enabled, translations }) => ({
          id,
          title,
          translations,
          description,
          videoUrl,
          coverUrl,
          sortNo,
          enabled,
        }),
      )}
    />
  );
}
