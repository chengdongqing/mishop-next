"use client";
import { Skeleton } from "antd";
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
      aria-label={label}
      data-native-personalization-skeleton
      style={{ display: "grid", gap: 20, width: "100%", paddingBlock: 8 }}
    >
      {Array.from({ length: count }, (_, index) => (
        <div key={index} aria-hidden="true" style={{ display: "grid", gap: 8 }}>
          <Skeleton.Input
            active
            size="small"
            style={{ width: index === 1 ? 126 : 104, height: 16 }}
          />
          <Skeleton.Input active block style={{ height: 38, borderRadius: 6 }} />
        </div>
      ))}
    </div>
  );
}
