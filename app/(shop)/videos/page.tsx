import { getShopT } from "@/i18n/shop/server";
import Breadcrumb from "@/components/ui/breadcrumb";
import VideoCard from "@/components/ui/video-card";
import { findVideos } from "@/services/videos";

// export const dynamic = 'force-static';

export default async function VideosPage() {
  const t = await getShopT();
  const videos = await findVideos();

  return (
    <>
      <Breadcrumb value={t("shopHome.videoList")} />
      <section className={"bg-primary"}>
        <div className={"w-primary"}>
          <Title title={t("shopHome.allVideos")} />
          <ul className={"grid grid-cols-2 gap-3.5 py-4"}>
            {videos.map((video) => (
              <VideoCard key={video.id} video={video} large />
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}

function Title({ title }: { title: string }) {
  return (
    <h1
      className={
        "h-[80] bg-[var(--color-bg)] ps-[40px] text-xl leading-[80px] text-[var(--color-text-primary)]"
      }
    >
      {title}
    </h1>
  );
}
