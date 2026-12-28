"use client";
import { Button, Space, Tooltip, type ButtonProps } from "antd";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useListDetailScope } from "@/components/ui/list-detail-flow";

export function AdminRowActions({ children }: { children: ReactNode }) {
  return (
    <Space size={2} align="center" className="admin-row-actions whitespace-nowrap">
      {children}
    </Space>
  );
}

type ActionProps = ButtonProps & { label: string };
export function AdminRowAction({ label, ...props }: ActionProps) {
  const retained = useListDetailScope();
  const internal =
    props.href?.startsWith("/") && !props.href.startsWith("//") && props.target !== "_blank";
  return (
    <Tooltip title={label}>
      {retained && internal ? (
        <RouteRowAction {...props} label={label} />
      ) : (
        <RowActionButton {...props} label={label} />
      )}
    </Tooltip>
  );
}
function RowActionButton({ label, className, ...props }: ActionProps) {
  return (
    <Button
      {...props}
      className={["admin-row-action", className].filter(Boolean).join(" ")}
      type="text"
      aria-label={props["aria-label"] ?? label}
    />
  );
}
function RouteRowAction({ label, onClick, ...props }: ActionProps) {
  const router = useRouter();
  return (
    <RowActionButton
      {...props}
      label={label}
      onClick={(event) => {
        onClick?.(event);
        if (
          event.defaultPrevented ||
          !props.href ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          event.button !== 0
        )
          return;
        event.preventDefault();
        router.push(props.href, { scroll: false });
      }}
    />
  );
}
