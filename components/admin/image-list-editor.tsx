"use client";
import { useState } from "react";
import MediaUpload from "./media-upload";
import ProductThumbnail from "@/app/admin/products/thumbnail";
import Button from "@/components/ui/button";
export default function ImageListEditor({
  images,
  onChange,
  max = 30,
}: {
  images: string[];
  onChange: (next: string[]) => void;
  max?: number;
}) {
  const [url, setUrl] = useState("");
  function update(next: string[]) {
    onChange(next);
  }
  function add(src: string) {
    if (src.trim() && images.length < max) update([...images, src.trim()]);
  }
  function move(i: number, delta: number) {
    const next = [...images];
    [next[i], next[i + delta]] = [next[i + delta], next[i]];
    update(next);
  }
  return (
    <div className="space-y-3">
      {images.map((image, i) => (
        <div key={i} className="flex items-center gap-3 rounded-md bg-neutral-50 px-3 py-2">
          <ProductThumbnail src={image} />
          <input
            aria-label={`图片 ${i + 1} 地址`}
            className="flex-1"
            value={image}
            onChange={(event) => update(images.with(i, event.target.value))}
          />
          <button type="button" aria-label="上移" disabled={i === 0} onClick={() => move(i, -1)}>
            ↑
          </button>
          <button
            type="button"
            aria-label="下移"
            disabled={i === images.length - 1}
            onClick={() => move(i, 1)}
          >
            ↓
          </button>
          <button
            type="button"
            className="text-red-600"
            onClick={() => update(images.filter((_, j) => j !== i))}
          >
            移除
          </button>
        </div>
      ))}
      {images.length < max && (
        <div className="flex flex-wrap items-start gap-3">
          <div className="flex min-w-60 flex-1 items-center gap-2">
            <input
              aria-label="新图片地址"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="粘贴图片链接"
            />
            <Button
              type="button"
              size="small"
              outlined
              disabled={!url.trim()}
              className="w-auto shrink-0"
              onClick={() => {
                add(url);
                setUrl("");
              }}
            >
              添加
            </Button>
          </div>
          <MediaUpload
            scope="product"
            multiple
            onUploadedMany={(urls) => update([...images, ...urls].slice(0, max))}
          />
        </div>
      )}
    </div>
  );
}
