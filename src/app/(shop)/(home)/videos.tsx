import { getLocale } from "next-intl/server";
import { getShopT } from "@/i18n/shop/server";
import SectionHeader from "@/components/layout/section-header";
import VideoCard from "@/components/ui/video-card";
import { findVideos } from "@/modules/storefront/content";

export default async function Videos() {
  const t = await getShopT();
  const videos = await findVideos(4, await getLocale());

  if (!videos.length) {
    return null;
  }

  return (
    <section className="w-primary @container max-w-full pb-6">
      <SectionHeader
        title={t("shopHome.videos")}
        href="/videos"
        moreLabel={t("shopHome.browseMore")}
      />

      <ul className="grid grid-cols-1 gap-[var(--grid-gap)] @min-[480px]:grid-cols-2 @min-[900px]:grid-cols-4">
        {videos.map((video) => (
          <VideoCard key={video.id} video={video} />
        ))}
      </ul>
    </section>
  );
}
