"use client";
import Image from "next/image";
import { useState } from "react";
import { PhotoIcon } from "@heroicons/react/24/outline";
export default function ProductThumbnail({ src }: { src?: string | null }) {
  return <ThumbnailImage key={src ?? ""} src={src} />;
}
function ThumbnailImage({ src }: { src?: string | null }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50">
      {!failed && src && /^(https?:\/\/|\/[^/])/.test(src) ? (
        <Image
          src={src}
          alt=""
          width={56}
          height={56}
          unoptimized
          className="size-full object-contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <PhotoIcon className="size-6 text-neutral-400" aria-hidden="true" />
      )}
    </div>
  );
}
