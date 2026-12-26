import { getDatabase } from "@/infrastructure/database";
import { videos } from "@/lib/schema";
import { eq } from "drizzle-orm";
import { PUBLIC_TAGS, publicData } from "@/modules/storefront/public-cache";

export function findVideos(limit?: number) {
  return publicData(["videos", String(limit ?? -1)], [PUBLIC_TAGS.videos], async () => {
    return getDatabase()
      .select({
        id: videos.id,
        title: videos.title,
        videoUrl: videos.videoUrl,
        coverUrl: videos.coverUrl,
        description: videos.description,
      })
      .from(videos)
      .where(eq(videos.enabled, true))
      .limit(limit ?? -1)
      .orderBy(videos.sortNo, videos.id);
  });
}
