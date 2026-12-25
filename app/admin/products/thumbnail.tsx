"use client";
import Image from "next/image";
import { useState } from "react";
import { PhotoIcon, UserCircleIcon } from "@heroicons/react/24/outline";
export default function ProductThumbnail({
  src,
  large = false,
  avatar = false,
}: {
  src?: string | null;
  large?: boolean;
  avatar?: boolean;
}) {
  return <ThumbnailImage key={src ?? ""} src={src} large={large} avatar={avatar} />;
}
function ThumbnailImage({
  src,
  large,
  avatar,
}: {
  src?: string | null;
  large: boolean;
  avatar: boolean;
}) {
  const Placeholder = avatar ? UserCircleIcon : PhotoIcon;
  const [failed, setFailed] = useState(false);
  return (
    <div
      className={
        large
          ? "grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-lg"
          : "grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg border border-neutral-200"
      }
      style={{ backgroundColor: "white" }}
      data-product-image-surface=""
    >
      {!failed && src && /^(https?:\/\/|\/[^/])/.test(src) ? (
        <Image
          src={src}
          alt=""
          width={large ? 320 : 56}
          height={large ? 240 : 56}
          unoptimized
          className="size-full object-contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <Placeholder
          className={
            large
              ? avatar
                ? "size-20 text-[#757575]"
                : "size-10 text-[#757575]"
              : "size-6 text-[#757575]"
          }
          aria-hidden="true"
        />
      )}
    </div>
  );
}
