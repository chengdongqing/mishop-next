import type { PropsWithChildren } from "react";
import styles from "./styles.module.css";

/** Resource categories, basic settings, and assets share a bounded workspace. */
export default function ResourceWorkspace({ children }: PropsWithChildren) {
  return (
    <div className="@container min-w-0 max-w-full" data-resource-workspace>
      <div className={`grid min-w-0 ${styles.grid}`}>{children}</div>
    </div>
  );
}
