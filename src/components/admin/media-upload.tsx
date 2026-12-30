"use client";
import { useId, useRef, useState } from "react";
import { useAdminT } from "@/i18n/admin/client";
import { ArrowUpTrayIcon } from "@heroicons/react/24/outline";
import Button from "@/components/ui/button";
import { Button as AdminButton, Tooltip } from "antd";
import AdminAntdProvider from "./antd-provider";
import { mediaLimit, type MediaKind } from "@/modules/media/media-types";

export default function MediaUpload({
  kind = "image",
  scope,
  onUploaded,
  onUploadedMany,
  disabled = false,
  multiple = false,
  adminAction,
}: {
  kind?: MediaKind;
  scope: "product" | "content";
  onUploaded?: (url: string) => void;
  onUploadedMany?: (urls: string[]) => void;
  disabled?: boolean;
  multiple?: boolean;
  adminAction?: {
    upload: string;
    uploading: string;
    hint: string;
    tooLarge: string;
    failed: string;
  };
}) {
  const t = useAdminT();
  const input = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const tooltipHint =
    adminAction?.hint ?? (kind === "image" ? t("catalog.detailImageHint") : undefined);
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  async function upload(files: FileList | null) {
    if (!files?.length || disabled) return;
    const selected = Array.from(files);
    if (!adminAction && selected.some((f) => f.size > mediaLimit(kind))) {
      setError("文件太大，请选择符合限制的文件");
      return;
    }
    setPending(true);
    setError("");
    const uploaded: string[] = [],
      errors: string[] = [];
    try {
      for (const file of selected) {
        try {
          if (file.size > mediaLimit(kind)) throw Error(adminAction?.tooLarge ?? "文件太大");
          const result = await fetch("/api/admin/media?scope=" + scope + "&kind=" + kind, {
            method: "POST",
            headers: { "Content-Type": file.type },
            body: file,
          });
          const data = await result.json();
          if (!result.ok || typeof data.url !== "string")
            throw Error(data.error || adminAction?.failed || "上传失败");
          uploaded.push(data.url);
          onUploaded?.(data.url);
        } catch (e) {
          const message = e instanceof Error ? e.message : (adminAction?.failed ?? "上传失败");
          if (!adminAction) throw e;
          errors.push(`${file.name}: ${message}`);
        }
      }
      if (errors.length) setError(errors.join("; "));
    } catch (e) {
      setError(e instanceof Error ? e.message : (adminAction?.failed ?? "上传失败"));
    } finally {
      if (uploaded.length) onUploadedMany?.(uploaded);
      setPending(false);
      if (input.current) input.current.value = "";
    }
  }
  const uploadButton = adminAction ? (
    <AdminButton
      htmlType="button"
      size="small"
      loading={pending}
      disabled={disabled}
      aria-describedby={hintId}
      icon={<ArrowUpTrayIcon className="size-4 pointer-events-none" aria-hidden="true" />}
      className="shrink-0 cursor-pointer disabled:cursor-not-allowed"
      onClick={() => input.current?.click()}
    >
      {pending ? adminAction.uploading : adminAction.upload}
    </AdminButton>
  ) : (
    <Button
      type="button"
      outlined
      gray
      size="small"
      loading={pending}
      disabled={disabled}
      aria-describedby={tooltipHint ? hintId : undefined}
      className="w-auto gap-1 rounded-md px-2.5"
      onClick={() => input.current?.click()}
    >
      <ArrowUpTrayIcon className="size-4" aria-hidden="true" />
      {pending ? "上传中" : "上传" + (kind === "video" ? "视频" : "图片")}
    </Button>
  );
  return (
    <div
      className={
        adminAction ? "grid shrink-0 content-start justify-items-start gap-1" : "space-y-1"
      }
      data-media-uploading={pending ? "true" : undefined}
      data-admin-upload-actions={!!adminAction || undefined}
    >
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
      {tooltipHint ? (
        <AdminAntdProvider>
          <Tooltip
            title={adminAction ? `${adminAction.upload} · ${tooltipHint}` : tooltipHint}
            trigger={["hover", "focus"]}
            mouseEnterDelay={0.1}
          >
            {uploadButton}
          </Tooltip>
        </AdminAntdProvider>
      ) : (
        uploadButton
      )}
      {tooltipHint ? (
        <span id={hintId} className="sr-only">
          {tooltipHint}
        </span>
      ) : (
        <p className="text-[10px] text-neutral-500">MP4 / WebM，最大 150 MB</p>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
