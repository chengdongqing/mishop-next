import type { PropsWithChildren, ReactNode } from "react";
import styles from "./styles.module.css";
export default function StepCard({
  title,
  actions,
  children,
}: PropsWithChildren<{ title: string; actions?: ReactNode }>) {
  return (
    <section className={styles.step}>
      <div className={styles.header}>
        <h2 className={styles.title}>{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}
