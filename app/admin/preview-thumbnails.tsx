"use client";
import { useAdminT } from "@/i18n/admin/client";
import { useState } from "react";
import ProductThumbnail from "./products/thumbnail";
import AdminImagePreview from "@/components/admin/admin-image-preview";
export default function PreviewThumbnails({ label, urls }: { label: string; urls: string[] }) {
  const t = useAdminT();
  const [index, select] = useState<number | null>(null);
  return (
    <div className="flex flex-wrap gap-2">
      {urls.map((src, i) => (
        <button
          type="button"
          key={i}
          aria-haspopup="dialog"
          aria-label={t("ops.image.preview", { label, n: i + 1, total: urls.length })}
          className="cursor-pointer rounded-lg hover:ring-1 hover:ring-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          onClick={() => select(i)}
        >
          <ProductThumbnail src={src} />
        </button>
      ))}
      {index !== null && urls[index] !== undefined && (
        <AdminImagePreview urls={urls} index={index} onClose={() => select(null)} />
      )}
    </div>
  );
}
