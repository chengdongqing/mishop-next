import { Spin } from "antd";
import AdminSkeleton, { type AdminSkeletonVariant } from "@/components/admin/admin-skeleton";
import classNames from "classnames";
import { PropsWithChildren, ReactNode } from "react";
import styles from "./Scaffold.module.css";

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
    <div className={styles.page}>
      <div className={styles.page_header}>
        <div className={styles.heading}>
          <h1 className={styles.title}>{props.title}</h1>
          {props.description && <p className={styles.description}>{props.description}</p>}
        </div>
        {props.actions && <div className={styles.actions}>{props.actions}</div>}
      </div>
      <div
        aria-busy={props.loading === true}
        className={classNames(cardWrap && styles.page_content)}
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
