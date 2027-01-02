import styles from "./PreviewCanvasSkeleton.module.css";

/** The containing preview slot owns its dimensions and loading announcement. */
export default function PreviewCanvasSkeleton() {
  return (
    <div
      aria-hidden="true"
      data-preview-canvas-skeleton=""
      className={`${styles.surface} pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]`}
    >
      <span data-preview-loading-shimmer="" className={styles.shimmer} />
    </div>
  );
}
