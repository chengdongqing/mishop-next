import { Spin } from "antd";
import AdminSkeleton, { type AdminSkeletonVariant } from "@/components/admin/admin-skeleton";
import { PropsWithChildren, ReactNode } from "react";
import AdminPageHeader, { adminWorkspacePageClass } from "@/components/admin/page-header";

interface ScaffoldProps extends PropsWithChildren {
  title: string;
  description?: string;
  actions?: ReactNode;
  loading?: boolean;
  initialLoading?: boolean;
  initialSkeleton?: Extract<AdminSkeletonVariant, "table" | "resources" | "grid" | "fonts">;
  cardWrap?: boolean;
}

export function Scaffold({ cardWrap = true, ...props }: ScaffoldProps) {
  return (
    <div className={adminWorkspacePageClass}>
      <AdminPageHeader
        variant="workspace"
        title={props.title}
        description={props.description}
        actions={props.actions}
      />
      <div
        aria-busy={props.loading === true}
        className={
          cardWrap
            ? "mb-[20px] min-w-0 rounded-[var(--pod-admin-card-radius,12px)] border border-[var(--pod-admin-border,#e5e5e5)] bg-[var(--pod-admin-surface,#fff)] p-[20px]"
            : undefined
        }
      >
        {props.initialSkeleton ? (
          props.initialLoading ? (
            <AdminSkeleton variant={props.initialSkeleton} contentOnly />
          ) : (
            props.children
          )
        ) : (
          <Spin spinning={props.loading === true}>{props.children}</Spin>
        )}
      </div>
    </div>
  );
}
