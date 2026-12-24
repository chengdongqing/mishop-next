import { getDatabase } from "@/infrastructure/database";
import { videos } from "@/lib/schema";
import { eq } from "drizzle-orm";

export function findVideos(limit?: number) {
  return getDatabase()
    .select()
    .from(videos)
    .where(eq(videos.enabled, true))
    .limit(limit ?? -1)
    .orderBy(videos.sortNo, videos.id);
}
