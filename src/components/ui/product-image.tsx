"use client";
import { useState } from "react";
import Image from "next/image";
import clsx from "clsx";
import { PhotoIcon } from "@heroicons/react/24/outline";
type Props = {
  src?: string | null;
  alt: string;
  width: number;
  height: number;
  className?: string;
  loading?: "lazy" | "eager";
};
export default function ProductImage(props: Props) {
  return <Thumbnail key={props.src ?? ""} {...props} />;
}
function Thumbnail({ src, alt, width, height, className, loading }: Props) {
  const [failed, setFailed] = useState(false);
  if (!src || failed || !/^(https?:\/\/|\/[^/])/.test(src))
    return (
      <span
        role="img"
        aria-label={alt || "商品图片暂无"}
        className={clsx(
          "inline-flex shrink-0 items-center justify-center rounded-md bg-neutral-100 text-neutral-400",
          className,
        )}
        style={{ width, height }}
      >
        <PhotoIcon className="size-1/2" aria-hidden="true" />
      </span>
    );
  return (
    <Image
      data-shop-media-surface=""
      src={src}
      alt={alt}
      width={width}
      height={height}
      loading={loading}
      unoptimized
      draggable={false}
      className={clsx("object-contain", className)}
      onError={() => setFailed(true)}
    />
  );
}
