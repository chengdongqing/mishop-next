import { PhotoIcon } from "@heroicons/react/24/outline";

/** The containing preview slot owns its dimensions and loading announcement. */
export default function PreviewCanvasSkeleton() {
  return (
    <div
      aria-hidden="true"
      data-preview-canvas-skeleton=""
      className="pointer-events-none absolute inset-0 grid place-items-center overflow-hidden rounded-[inherit] bg-[var(--color-bg-secondary)] [container-type:size]"
    >
      <PhotoIcon className="size-[min(25cqmin,88px)] text-[var(--color-text-muted)] opacity-65 motion-safe:animate-pulse" />
    </div>
  );
}
