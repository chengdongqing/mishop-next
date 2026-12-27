"use client";

import { ShopDialog } from "@/components/ui/shop-dialog";
import ProductImage from "@/components/ui/product-image";
import { useShopT } from "@/i18n/shop/client";
import type { Video } from "@/types/video";
import { PlayIcon } from "@heroicons/react/24/solid";
import { FilmIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import { useState } from "react";

export default function VideoCard({ video, large }: { video: Video; large?: boolean }) {
  const t = useShopT();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const label = t("shopHome.playVideo", { title: video.title });

  return (
    <li className="shop-card min-w-0 overflow-hidden">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        className="group flex h-full w-full min-w-0 cursor-pointer flex-col rounded-xl text-center focus-visible:-outline-offset-2"
        onClick={() => {
          setMounted(true);
          setOpen(true);
        }}
      >
        <div className="relative aspect-[5/3] w-full overflow-hidden rounded-t-xl bg-[var(--shop-surface-soft)]">
          <ProductImage
            alt={video.title}
            src={video.coverUrl}
            width={large ? 606 : 296}
            height={large ? 364 : 177}
            className="h-full! w-full! object-cover! transition-transform duration-300 group-hover:scale-[1.025] motion-reduce:transition-none motion-reduce:transform-none"
          />
          <span className="absolute inset-x-0 bottom-0 h-1/3 bg-linear-to-t from-black/45 to-transparent" />
          <span
            aria-hidden="true"
            className={clsx(
              "absolute inset-s-3 bottom-3 grid place-items-center rounded-full border border-white/65 bg-black/55 text-white transition-colors group-hover:border-[var(--color-primary)] group-hover:bg-[var(--color-primary)] group-focus-visible:border-[var(--color-primary)] group-focus-visible:bg-[var(--color-primary)] sm:inset-s-4 sm:bottom-4",
              large ? "size-12 sm:size-14" : "size-10",
            )}
          >
            <PlayIcon
              className={clsx(
                "size-5 translate-x-[1px] rtl:-translate-x-[1px]",
                large && "sm:size-7",
              )}
            />
          </span>
        </div>
        <div
          className={clsx(
            "flex w-full min-w-0 flex-1 flex-col justify-center gap-2 px-4 py-4",
            large ? "min-h-[116px] sm:px-6 sm:py-5" : "min-h-[88px]",
          )}
        >
          <h3
            title={video.title}
            className={clsx(
              "line-clamp-2 break-words font-semibold text-[var(--color-text-primary)]",
              large ? "text-lg" : "text-sm",
            )}
          >
            {video.title}
          </h3>
          {video.description && (
            <p
              className={clsx(
                "line-clamp-2 break-words leading-relaxed text-[var(--color-text-secondary)]",
                large ? "text-sm" : "text-xs",
              )}
            >
              {video.description}
            </p>
          )}
        </div>
      </button>
      {mounted && (
        <ShopDialog
          open={open}
          title={video.title}
          width={880}
          footer={null}
          onCancel={() => setOpen(false)}
          afterClose={() => setMounted(false)}
        >
          {open && <VideoPlayer video={video} label={label} />}
        </ShopDialog>
      )}
    </li>
  );
}

/** Keep native media controls (including keyboard/fullscreen), and mount
 * media only after opening; closing/unmounting stops its playback. */
function VideoPlayer({ video, label }: { video: Video; label: string }) {
  const t = useShopT();
  const [failed, setFailed] = useState(false);
  return (
    <div className="overflow-hidden rounded-xl bg-black">
      {failed ? (
        <div
          role="alert"
          className="grid min-h-44 place-content-center justify-items-center gap-3 px-4 py-8 text-center text-white"
        >
          <FilmIcon className="size-9 text-white/65" aria-hidden="true" />
          <p className="text-sm">{t("shopHome.videoUnavailable")}</p>
        </div>
      ) : (
        <video
          src={video.videoUrl}
          aria-label={label}
          className="block max-h-[calc(100dvh-160px)] min-h-0 w-full bg-black object-contain"
          autoPlay
          controls
          playsInline
          preload="metadata"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}
