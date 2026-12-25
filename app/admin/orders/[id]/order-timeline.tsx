import { dateLabel } from "../presentation";
import styles from "./order-timeline.module.css";

export type OrderTimelineEvent = readonly [label: string, time: Date | null | undefined];

export default function OrderTimeline({
  events,
  label = "订单进度记录",
  locale = "zh-CN",
}: {
  events: readonly OrderTimelineEvent[];
  label?: string;
  locale?: string;
}) {
  const entries = events.filter(([, time]) => !!time);
  return (
    <ol className={styles.timeline} aria-label={label}>
      {entries.map(([label, time], index) => (
        <li key={label} className={styles.event}>
          <span className={styles.marker} aria-hidden="true" data-timeline-marker />
          {index < entries.length - 1 && (
            <span className={styles.connector} aria-hidden="true" data-timeline-connector />
          )}
          <div className={styles.content}>
            <p className={styles.label}>{label}</p>
            <p className={styles.time}>{dateLabel(time, locale)}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
