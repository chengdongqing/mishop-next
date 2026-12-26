import type { ReactNode } from "react";

type Variant = "flash" | "launch";
const heroBase =
  "flex items-center justify-between gap-[16px] rounded-[20px] border border-[var(--color-border)] bg-[var(--color-bg)] p-[24px] shadow-[0_4px_18px_rgb(0_0_0/0.025)]";
const heroCompact = {
  flash:
    "[@media(max-width:680px)]:flex-col [@media(max-width:680px)]:items-start [@media(max-width:680px)]:p-[17px]",
  launch:
    "[@media(max-width:580px)]:flex-col [@media(max-width:580px)]:items-start [@media(max-width:580px)]:p-[18px]",
} as const;

export function OperationsHero({
  variant,
  eyebrow,
  title,
  description,
  actions,
}: {
  variant: Variant;
  eyebrow: ReactNode;
  title: ReactNode;
  description: ReactNode;
  actions: ReactNode;
}) {
  return (
    <header className={`${heroBase} ${heroCompact[variant]}`}>
      <div>
        <div className="mb-[8px] text-[12px] font-[650] text-[var(--action-text)]">{eyebrow}</div>
        <h1 className="m-0 text-[clamp(24px,2.4vw,32px)] font-[650] leading-[1.25] text-[var(--color-text-primary)]">
          {title}
        </h1>
        <p
          className={`my-[5px] text-[13px] leading-[1.65] text-[var(--color-text-secondary)] ${variant === "launch" ? "wrap-anywhere" : ""}`}
        >
          {description}
        </p>
      </div>
      {actions}
    </header>
  );
}

export function OperationsSummary({
  variant,
  children,
}: {
  variant: Variant;
  children: ReactNode;
}) {
  return (
    <div
      className={`grid grid-cols-4 gap-[14px] ${variant === "flash" ? "[@media(max-width:1050px)]:grid-cols-2" : "[@media(max-width:900px)]:grid-cols-2 [@media(max-width:580px)]:gap-[9px]"}`}
    >
      {children}
    </div>
  );
}

type MetricInfo = { label: ReactNode; value: ReactNode; icon: ReactNode };
function MetricContents({ variant, label, value, icon }: MetricInfo & { variant: Variant }) {
  return (
    <>
      <span
        className={`grid size-[44px] shrink-0 place-items-center rounded-[12px] bg-[color-mix(in_srgb,var(--color-primary)_11%,var(--color-bg))] text-[var(--action-text)] ${variant === "flash" ? "[@media(max-width:680px)]:size-[34px]" : "[@media(max-width:580px)]:size-[34px]"}`}
      >
        {icon}
      </span>
      {variant === "flash" ? (
        <div>
          <p className="m-0 mb-[3px] text-[13px] leading-[1.4] text-[var(--color-text-muted)]">
            {label}
          </p>
          <strong className="text-[25px] font-[680] leading-[1.15] text-[var(--color-text-primary)] tabular-nums [@media(max-width:680px)]:text-[21px]">
            {value}
          </strong>
        </div>
      ) : (
        <span>
          <span className="mb-[3px] block text-[13px] leading-[1.4] text-[var(--color-text-secondary)]">
            {label}
          </span>
          <strong className="text-[25px] font-[680] leading-[1.15] text-[var(--color-text-primary)] tabular-nums [@media(max-width:580px)]:text-[22px]">
            {value}
          </strong>
        </span>
      )}
    </>
  );
}
const metricBase =
  "flex min-w-0 items-center gap-[13px] rounded-[14px] border border-[var(--color-border)] bg-[var(--color-bg)] p-[18px]";
export function OperationMetric(
  props: MetricInfo &
    ({ variant: "flash" } | { variant: "launch"; pressed: boolean; onClick: () => void }),
) {
  if (props.variant === "flash")
    return (
      <article
        className={`${metricBase} [@media(max-width:680px)]:gap-[8px] [@media(max-width:680px)]:p-[12px]`}
      >
        <MetricContents {...props} />
      </article>
    );
  return (
    <button
      type="button"
      className={`${metricBase} cursor-pointer text-start transition-[border-color,background] duration-[180ms] hover:border-[color-mix(in_srgb,var(--color-primary)_55%,var(--color-border))] aria-pressed:border-[color-mix(in_srgb,var(--color-primary)_55%,var(--color-border))] aria-pressed:bg-[color-mix(in_srgb,var(--color-primary)_4%,var(--color-bg))] [@media(max-width:580px)]:gap-[8px] [@media(max-width:580px)]:p-[12px]`}
      aria-pressed={props.pressed}
      onClick={props.onClick}
    >
      <MetricContents {...props} />
    </button>
  );
}

/** List surface must be an inline-size query container, not the full viewport. */
export function OperationsListToolbar({
  variant,
  id,
  title,
  notice,
  children,
}: {
  variant: Variant;
  id: string;
  title: ReactNode;
  notice?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className={`grid grid-cols-[minmax(100px,1fr)_minmax(0,386px)] items-center gap-[12px] border-b border-[var(--color-border)] px-[20px] py-[12px] [@container_(max-width:490px)]:grid-cols-[minmax(0,1fr)] [@container_(max-width:490px)]:gap-[8px] ${variant === "flash" ? "[@media(max-width:680px)]:px-[14px]" : "[@media(max-width:580px)]:p-[14px]"}`}
    >
      <div className="min-w-0">
        <h2 id={id} className="m-0 text-[16px] font-[650] text-[var(--color-text-primary)]">
          {title}
        </h2>
        {notice}
      </div>
      <div className="grid min-w-0 grid-cols-[minmax(112px,144px)_minmax(0,1fr)] items-center gap-[8px] [@container_(max-width:270px)]:grid-cols-[minmax(0,1fr)]">
        {children}
      </div>
    </div>
  );
}
