"use client";

import { EllipsisHorizontalIcon } from "@heroicons/react/24/outline";
import { Button, Dropdown, type MenuProps } from "antd";
import { useAdminT } from "@/i18n/admin/client";

/** One compact overflow control for admin list actions. */
export default function AdminMoreActions({
  items,
  disabled,
  loading = false,
  label,
}: {
  items: NonNullable<MenuProps["items"]>;
  disabled?: boolean;
  loading?: boolean;
  label?: string;
}) {
  const t = useAdminT();
  if (!items.length) return null;
  return (
    <Dropdown
      rootClassName="mishop-admin-more-menu"
      menu={{ items }}
      disabled={disabled || loading}
      trigger={["hover", "click"]}
    >
      <Button
        type="text"
        className="admin-row-action"
        disabled={disabled || loading}
        loading={loading}
        aria-busy={loading || undefined}
        aria-label={label ?? t("binding.moreActions")}
        icon={<EllipsisHorizontalIcon className="size-[18px] shrink-0" aria-hidden="true" />}
      />
    </Dropdown>
  );
}
