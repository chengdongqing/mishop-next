import { dateLabel } from "../presentation";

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
    <ol className="m-0 list-none p-0" aria-label={label}>
      {entries.map(([label, time], index) => (
        <li
          key={label}
          className="relative grid grid-cols-[13px_minmax(0,1fr)] gap-x-[11px] text-[14px] not-last:pb-[16px]"
        >
          <span
            className="pointer-events-none absolute start-[6.5px] top-[6px] z-1 size-[8px] -translate-x-1/2 rounded-full bg-[#ff6700] rtl:translate-x-1/2"
            aria-hidden="true"
            data-timeline-marker
          />
          {index < entries.length - 1 && (
            <span
              className="pointer-events-none absolute start-[6.5px] top-[10px] bottom-[-10px] w-px -translate-x-1/2 bg-[var(--admin-border,#e5e5e5)] rtl:translate-x-1/2"
              aria-hidden="true"
              data-timeline-connector
            />
          )}
          <div className="col-start-2 min-w-0 wrap-anywhere">
            <p className="m-0 font-medium leading-[20px]">{label}</p>
            <p className="mt-[4px] mb-0 text-[12px] leading-[18px] text-[var(--admin-secondary,#757575)]">
              {dateLabel(time, locale)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
