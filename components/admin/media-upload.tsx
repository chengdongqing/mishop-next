"use client";
import { useRef, useState } from "react";
import { ArrowUpTrayIcon } from "@heroicons/react/24/outline";
import Button from "@/components/ui/button";
import { mediaLimit, type MediaKind } from "@/modules/media/media-types";

export default function MediaUpload({
  kind = "image",
  scope,
  onUploaded,
  onUploadedMany,
  disabled = false,
  multiple = false,
}: {
  kind?: MediaKind;
  scope: "product" | "content";
  onUploaded?: (url: string) => void;
  onUploadedMany?: (urls: string[]) => void;
  disabled?: boolean;
  multiple?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    const selected = Array.from(files);
    if (selected.some((f) => f.size > mediaLimit(kind))) {
      setError("文件太大，请选择符合限制的文件");
      return;
    }
    setPending(true);
    setError("");
    const uploaded: string[] = [];
    try {
      for (const file of selected) {
        const result = await fetch("/api/admin/media?scope=" + scope + "&kind=" + kind, {
          method: "POST",
          headers: { "Content-Type": file.type },
          body: file,
        });
        const data = await result.json();
        if (!result.ok || typeof data.url !== "string") throw Error(data.error || "上传失败");
        uploaded.push(data.url);
        onUploaded?.(data.url);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "上传失败");
    } finally {
      if (uploaded.length) onUploadedMany?.(uploaded);
      setPending(false);
      if (input.current) input.current.value = "";
    }
  }
  return (
    <div className="space-y-1" data-media-uploading={pending ? "true" : undefined}>
      <input
        ref={input}
        type="file"
        hidden
        multiple={multiple}
        accept={
          kind === "video" ? "video/mp4,video/webm" : "image/jpeg,image/png,image/webp,image/gif"
        }
        onChange={(e) => void upload(e.currentTarget.files)}
        disabled={disabled || pending}
      />
      <Button
        type="button"
        outlined
        gray
        size="small"
        loading={pending}
        disabled={disabled}
        className="w-auto gap-1 rounded-md px-2.5"
        onClick={() => input.current?.click()}
      >
        <ArrowUpTrayIcon className="size-4" aria-hidden="true" />
        {pending ? "上传中" : "上传" + (kind === "video" ? "视频" : "图片")}
      </Button>
      <p className="text-[10px] text-neutral-500">
        {kind === "video" ? "MP4 / WebM，最大 150 MB" : "JPG、PNG、WebP、GIF，最大 8 MB"}
      </p>
      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
