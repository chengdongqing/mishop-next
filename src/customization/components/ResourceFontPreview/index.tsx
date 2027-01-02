import type { ComponentPropsWithRef, ReactNode } from "react";

type FontPreviewVariant = "library" | "uploaded";

/** Shared font card and editable sample. The variation only preserves the
 * existing modal/library versus uploaded-grid layout; no font data is changed. */
export function FontPreviewCard({
  variant,
  children,
}: {
  variant: FontPreviewVariant;
  children: ReactNode;
}) {
  return (
    <div
      className={`flex flex-col bg-[var(--pod-admin-surface)] rounded-[var(--pod-admin-card-radius)] border border-[var(--pod-admin-border)] px-[16px] py-[12px] ${variant === "library" ? "overflow-hidden" : "h-full"}`}
    >
      {children}
    </div>
  );
}
export function FontPreviewSample({
  variant,
  ...props
}: ComponentPropsWithRef<"div"> & { variant: FontPreviewVariant }) {
  return (
    <div
      {...props}
      className={`rounded-[var(--pod-admin-radius)] bg-[var(--pod-admin-subtle)] border-2 border-[var(--pod-admin-border)] p-[5px] text-[25px] ${variant === "library" ? "mt-[24px] mb-[16px] flex-1" : "w-full whitespace-pre-wrap [word-break:break-word] transition-[border-color] duration-200 hover:border-[var(--pod-admin-action-hover)] focus:border-[var(--pod-admin-action-hover)]"}`}
    />
  );
}
