import { getDatabase } from "@/infrastructure/database";
import { videos } from "@/lib/schema";

export function findVideos(limit?: number) {
  return getDatabase()
    .select()
    .from(videos)
    .limit(limit ?? -1)
    .orderBy(videos.sortNo);
}
