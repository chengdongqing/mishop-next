"use client";

import { CloseOutlined } from "@ant-design/icons";
import { Button, Popconfirm } from "antd";
import { useAdminT } from "@/i18n/admin/client";

/** Removes the artwork association only after local confirmation. */
export default function UnlinkArtworkButton({
  disabled,
  onConfirm,
}: {
  disabled: boolean;
  onConfirm: () => void;
}) {
  const t = useAdminT();
  return (
    <Popconfirm
      title={t("binding.unlinkDesign")}
      okText={t("common.confirm")}
      cancelText={t("common.cancel")}
      okButtonProps={{ danger: true, disabled }}
      disabled={disabled}
      onConfirm={() => {
        if (!disabled) onConfirm();
      }}
    >
      <Button
        type="text"
        aria-label={t("binding.unlinkDesign")}
        disabled={disabled}
        icon={<CloseOutlined />}
      />
    </Popconfirm>
  );
}
