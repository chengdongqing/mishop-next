import { getShopT } from "@/i18n/shop/server";
import SectionHeader from "@/components/layout/section-header";
import VideoCard from "@/components/ui/video-card";
import { findVideos } from "@/services/videos";

export default async function Videos() {
  const t = await getShopT();
  const videos = await findVideos(4);

  if (!videos.length) {
    return null;
  }

  return (
    <section className={"w-primary pb-6"}>
      <SectionHeader
        title={t("shopHome.videos")}
        href="/videos"
        moreLabel={t("shopHome.browseMore")}
      />

      <ul className={"grid grid-cols-4 gap-[var(--grid-gap)]"}>
        {videos.map((video) => (
          <VideoCard key={video.id} video={video} />
        ))}
      </ul>
    </section>
  );
}
