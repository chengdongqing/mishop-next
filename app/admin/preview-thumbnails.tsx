"use client";
import { useState } from "react";
import ProductThumbnail from "./products/thumbnail";
import { ImagePreview } from "@/components/ui/image-preview";
export default function PreviewThumbnails({ label, urls }: { label: string; urls: string[] }) {
  const [index, select] = useState<number | null>(null);
  return (
    <div className="flex flex-wrap gap-2">
      {urls.map((src, i) => (
        <button
          type="button"
          key={i}
          aria-haspopup="dialog"
          aria-label={`查看${label} 第 ${i + 1} 张图片，共 ${urls.length} 张`}
          className="cursor-pointer rounded-lg hover:ring-1 hover:ring-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          onClick={() => select(i)}
        >
          <ProductThumbnail src={src} />
        </button>
      ))}
      {index !== null && urls[index] !== undefined && (
        <ImagePreview urls={urls} index={index} onClose={() => select(null)} />
      )}
    </div>
  );
}
