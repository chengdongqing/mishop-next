import { seedTranslations } from "./translations";
import type { Transaction } from "@/infrastructure/database";
import { videosData } from "@/lib/placeholder-data";
import { videos } from "@/lib/schema";

export async function seedVideos(db: Transaction) {
  await db.insert(videos).values(
    videosData.map((video, index) => ({
      ...video,
      sortNo: index + 1,
      translations: seedTranslations("videos", {
        title: video.title,
        description: video.description,
      }),
    })),
  );
}
