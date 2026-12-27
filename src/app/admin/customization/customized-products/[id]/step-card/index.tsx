import type { PropsWithChildren, ReactNode } from "react";
export default function StepCard({
  title,
  actions,
  children,
}: PropsWithChildren<{ title: string; actions?: ReactNode }>) {
  return (
    <section
      data-pod-step-card
      className="m-0 min-w-0 rounded-[8px] border border-[var(--pod-admin-border)] bg-[var(--pod-admin-surface)] p-[24px] shadow-[0_2px_8px_rgb(18_34_66/5%)] [@media(max-width:768px)]:p-[16px]"
    >
      <div
        data-pod-step-heading
        className="mb-[24px] flex flex-wrap items-center justify-between gap-[12px] border-b border-[var(--pod-admin-border)] pb-[14px] [@media(max-width:768px)]:mb-[16px]"
      >
        <h2 className="m-0 text-[20px] font-[650] text-[var(--pod-admin-text)]">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}
