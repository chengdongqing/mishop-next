import type { PropsWithChildren } from "react";
import styles from "./styles.module.css";

/** Resource categories, basic settings, and assets share a bounded workspace. */
export default function ResourceWorkspace({ children }: PropsWithChildren) {
  return (
    <div className={styles.workspace} data-resource-workspace>
      <div className={styles.grid}>{children}</div>
    </div>
  );
}
