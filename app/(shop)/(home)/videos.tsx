import SectionHeader from "@/components/layout/section-header";
import VideoCard from "@/components/ui/video-card";
import { findVideos } from "@/services/videos";

export default async function Videos() {
  const videos = await findVideos(4);

  if (!videos.length) {
    return null;
  }

  return (
    <section className={"w-primary pb-6"}>
      <SectionHeader title="视频" href="/videos" />

      <ul className={"grid grid-cols-4 gap-[var(--grid-gap)]"}>
        {videos.map((video) => (
          <VideoCard key={video.id} video={video} />
        ))}
      </ul>
    </section>
  );
}
