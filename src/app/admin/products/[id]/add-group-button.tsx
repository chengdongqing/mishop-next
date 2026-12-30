"use client";

import { Button, Tooltip } from "antd";
import { PlusIcon } from "@heroicons/react/24/outline";
import AdminAntdProvider from "@/components/admin/antd-provider";

/** Product presentation groups share a compact square add control. Explicit
 * radius overrides the global AntD pill-shaped button theme. */
export default function AddGroupButton({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <AdminAntdProvider>
      <Tooltip title={label} mouseEnterDelay={0.1}>
        <Button
          htmlType="button"
          type="dashed"
          size="large"
          aria-label={label}
          icon={<PlusIcon className="size-7 pointer-events-none" aria-hidden="true" />}
          disabled={disabled}
          className="cursor-pointer disabled:cursor-not-allowed"
          style={{ width: 56, height: 56, borderRadius: 8 }}
          onClick={onClick}
        />
      </Tooltip>
    </AdminAntdProvider>
  );
}
