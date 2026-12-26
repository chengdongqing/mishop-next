import type { HTMLAttributes, ReactNode } from "react";

type Variant = "catalog" | "workspace";
/** Shared page frame used by native admin and matching first-load skeleton. */
export const adminWorkspacePageClass =
  "min-h-[calc(100vh-var(--pod-admin-header-height,50px))] px-[28px] pt-[32px] pb-[24px] [[data-admin-main]_&]:min-h-0 [[data-admin-main]_&]:p-0";
const workspaceHeadingClass = "min-w-[200px] flex-1";
const workspaceActionsClass =
  "flex min-w-0 flex-wrap items-center justify-end [&_.ant-space]:flex-wrap";
const headerBase = "rounded-2xl border admin-page-hero p-6";

export function AdminPageHeaderFrame({
  variant,
  heading,
  actions,
  className,
  ...props
}: Omit<HTMLAttributes<HTMLElement>, "children"> & {
  variant: Variant;
  heading: ReactNode;
  actions?: ReactNode;
}) {
  const workspace = variant === "workspace";
  return (
    <header
      {...props}
      className={`${headerBase} ${workspace ? "mb-[20px] flex flex-wrap items-center justify-between gap-x-[24px] gap-y-[18px]" : actions ? "admin-page-hero-soft flex items-end justify-between gap-5" : "admin-page-hero-soft"} ${className ?? ""}`}
    >
      <div className={workspace ? workspaceHeadingClass : undefined}>{heading}</div>
      {actions && (
        <div className={workspace ? workspaceActionsClass : "flex shrink-0 items-center gap-3"}>
          {actions}
        </div>
      )}
    </header>
  );
}

export default function AdminPageHeader({
  variant = "catalog",
  eyebrow,
  title,
  description,
  actions,
}: {
  variant?: Variant;
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  const workspace = variant === "workspace";
  return (
    <AdminPageHeaderFrame
      variant={variant}
      actions={actions}
      heading={
        <>
          {eyebrow && (
            <p className="mb-2 text-xs font-semibold tracking-wider text-[var(--action-text)]">
              {eyebrow}
            </p>
          )}
          <h1
            className={
              workspace
                ? "m-0 text-[28px] font-semibold leading-[1.3] text-[var(--admin-text,#333)]"
                : "text-3xl font-semibold tracking-tight"
            }
          >
            {title}
          </h1>
          {description && (
            <p
              className={
                workspace
                  ? "m-0 mt-[8px] max-w-[740px] text-[14px] leading-[1.6] text-[var(--admin-muted,#616161)]"
                  : "mt-2 text-sm text-neutral-600"
              }
            >
              {description}
            </p>
          )}
        </>
      }
    />
  );
}
