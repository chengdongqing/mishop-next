"use client";
import Image from "next/image";
import { useState } from "react";
import clsx from "clsx";

const fallback = "/avatar.webp";
export default function UserAvatar({
  src,
  size = 80,
  className,
  alt = "用户头像",
}: {
  src?: string | null;
  size?: number;
  className?: string;
  alt?: string;
}) {
  return (
    <AvatarImage key={src ?? fallback} src={src} size={size} className={className} alt={alt} />
  );
}
function AvatarImage({
  src,
  size,
  className,
  alt,
}: {
  src?: string | null;
  size: number;
  className?: string;
  alt: string;
}) {
  const [failed, setFailed] = useState(false);
  const url = !failed && src && /^(https?:\/\/|\/[^/])/.test(src) ? src : fallback;
  return (
    <Image
      src={url}
      unoptimized
      width={size}
      height={size}
      alt={alt}
      onError={() => setFailed(true)}
      className={clsx("rounded-full object-cover", className)}
    />
  );
}
