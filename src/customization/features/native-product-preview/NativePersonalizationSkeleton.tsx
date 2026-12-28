"use client";

import PreviewCanvasSkeleton from "@pod/components/PreviewCanvasSkeleton";
import styles from "@pod/features/(front)/styles.module.css";

function Block({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`${styles.NativeSkeletonBlock} block animate-pulse motion-reduce:animate-none ${className}`}
    />
  );
}
/** Shared initial personalization loading UI; actual fields remain mounted on edits. */
export default function NativePersonalizationSkeleton({
  label,
  rows = 3,
}: {
  label?: string;
  rows?: number;
}) {
  const count = Math.max(1, Math.min(5, Math.floor(rows)));
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label ?? "Loading customization"}
      data-native-personalization-skeleton=""
      className="grid w-full gap-5 py-2"
    >
      {Array.from({ length: count }, (_, index) => (
        <div key={index} aria-hidden="true" className="grid gap-2">
          <Block className={`h-4 rounded-[6px] ${index === 1 ? "w-[126px]" : "w-[104px]"}`} />
          <Block className="h-[38px] w-full rounded-[6px]" />
        </div>
      ))}
    </div>
  );
}
/** The validated product dimensions are owned by NativeMockup. This opaque
 * placeholder covers the incomplete raster without changing its aspect. */
export function NativeMockupSkeleton({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      data-native-mockup-skeleton=""
      className={`${styles.NativeMediaSkeleton} absolute! inset-0`}
    >
      <PreviewCanvasSkeleton />
    </div>
  );
}
export function NativePurchaseActionSkeleton({
  label,
  compact = false,
}: {
  label: string;
  compact?: boolean;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      data-native-action-skeleton=""
      className={compact ? "w-full" : "w-[300px] max-w-full"}
    >
      <Block className={`${styles.NativeActionSkeleton} h-[54px] w-full rounded-[6px]`} />
    </div>
  );
}
