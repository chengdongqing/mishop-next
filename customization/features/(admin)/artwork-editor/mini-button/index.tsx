import { HTMLProps } from "react";
import styles from "./styles.module.css";

export default function MiniButton(props: HTMLProps<HTMLDivElement>) {
  return <div className={styles.MiniButton} {...props} />;
}
