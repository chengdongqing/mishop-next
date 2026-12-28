"use client";
import { FilmIcon } from "@heroicons/react/24/outline";
import { useEffect, useRef, useState } from "react";

/** Shared native playback surface, created only when its dialog is opened. */
export default function VideoPlayer({
  src,
  label,
  unavailable,
  loading,
}: {
  src?: string | null;
  label: string;
  unavailable: string;
  loading?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(!src);
  const [pending, setPending] = useState(true);
  useEffect(() => {
    const video = ref.current;
    return () => {
      if (video && !video.paused) video.pause();
    };
  }, [src, failed]);
  return (
    <div className="relative overflow-hidden rounded-xl bg-black">
      {failed ? (
        <div
          role="alert"
          className="grid min-h-44 place-content-center justify-items-center gap-3 px-4 py-8 text-center text-white"
        >
          <FilmIcon className="size-9 text-white/65" aria-hidden="true" />
          <p className="text-sm">{unavailable}</p>
        </div>
      ) : (
        <>
          <video
            ref={ref}
            src={src ?? undefined}
            aria-label={label}
            className="block max-h-[calc(100dvh-160px)] min-h-0 w-full bg-black object-contain"
            autoPlay
            controls
            playsInline
            preload="metadata"
            onError={() => setFailed(true)}
            onCanPlay={() => setPending(false)}
            onPlaying={() => setPending(false)}
            onWaiting={() => setPending(true)}
          />
          {pending && loading && (
            <p
              role="status"
              className="pointer-events-none absolute inset-x-2 top-1/2 -translate-y-1/2 rounded-xl p-2 text-center text-sm text-white drop-shadow"
            >
              {loading}
            </p>
          )}
        </>
      )}
    </div>
  );
}
