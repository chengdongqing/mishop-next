import { getShopT } from "@/i18n/shop/server";
import Breadcrumb from "@/components/ui/breadcrumb";
import VideoCard from "@/components/ui/video-card";
import { FilmIcon } from "@heroicons/react/24/outline";
import { findVideos } from "@/services/videos";

export default async function VideosPage() {
  const t = await getShopT();
  const videos = await findVideos();

  return (
    <>
      <Breadcrumb value={t("shopHome.videoList")} />
      <section className="bg-primary pb-8">
        <div className="w-primary @container max-w-full py-5">
          <h1 className="shop-heading mb-5">{t("shopHome.allVideos")}</h1>
          {videos.length ? (
            <ul className="grid grid-cols-1 gap-[var(--grid-gap)] @min-[620px]:grid-cols-2">
              {videos.map((video) => (
                <VideoCard key={video.id} video={video} large />
              ))}
            </ul>
          ) : (
            <div className="shop-panel flex min-h-64 flex-col items-center justify-center gap-3 p-6 text-center text-[var(--color-text-secondary)]">
              <FilmIcon className="size-12 text-[var(--color-text-muted)]" aria-hidden="true" />
              {t("shopHome.noVideos")}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
