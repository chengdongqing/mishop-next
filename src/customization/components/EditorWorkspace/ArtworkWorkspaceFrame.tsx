import type { ReactNode } from "react";
import styles from "./artwork-workspace-frame.module.css";

/** The real editor and its initial placeholders use the exact same column tracks. */
export default function ArtworkWorkspaceFrame({
  previewOpen = true,
  left,
  center,
  right,
}: {
  previewOpen?: boolean;
  left: ReactNode;
  center: ReactNode;
  right: ReactNode;
}) {
  return (
    <div
      data-editor-workspace
      data-artwork-workspace
      data-preview-open={previewOpen}
      className={styles.frame}
    >
      <div className={styles.slot}>{left}</div>
      <div className={styles.slot}>{center}</div>
      <div className={styles.slot}>{right}</div>
    </div>
  );
}
