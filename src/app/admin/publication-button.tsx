"use client";
import { useAdminT } from "@/i18n/admin/client";
import { catalogError } from "@/i18n/admin/catalog-errors";

import { useState, useTransition } from "react";
import Button from "@/components/ui/button";
import { Switch, Tooltip } from "antd";
import AdminModal from "@/components/admin/admin-modal";
import { publishProduct } from "./actions";

export default function PublicationButton({
  id,
  name,
  enabled,
  version,
  display = "button",
  disabled = false,
  disabledReason,
}: {
  id: number;
  name: string;
  enabled: boolean;
  version?: string;
  display?: "button" | "switch";
  disabled?: boolean;
  disabledReason?: string;
}) {
  const t = useAdminT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const action = enabled ? t("catalog.unpublish") : t("catalog.publish");
  return (
    <div className="max-w-48" title={disabledReason}>
      {display === "switch" ? (
        <Tooltip title={action}>
          <span className="inline-flex">
            <Switch
              checked={enabled}
              loading={pending}
              disabled={disabled}
              aria-label={action + " " + name}
              onChange={() => {
                if (!disabled) setConfirmOpen(true);
              }}
            />
          </span>
        </Tooltip>
      ) : (
        <Button
          outlined
          gray
          type="button"
          className="h-[38px] w-auto rounded-md px-4"
          aria-label={action + name}
          loading={pending}
          disabled={disabled}
          aria-description={disabledReason}
          onClick={() => {
            if (!disabled) setConfirmOpen(true);
          }}
        >
          {pending ? t("catalog.submitting") : action}
        </Button>
      )}
      <AdminModal
        open={confirmOpen}
        title={action}
        width={420}
        okText={action}
        okButtonProps={{ danger: enabled }}
        maskClosable={false}
        confirmLoading={pending}
        onCancel={() => setConfirmOpen(false)}
        onOk={() => {
          setError("");
          startTransition(async () => {
            try {
              const result = await publishProduct(id, enabled, version);
              if (!result.ok) setError(catalogError(t, result.error));
            } catch {
              setError(t("catalog.publicationUnconfirmed"));
            } finally {
              setConfirmOpen(false);
            }
          });
        }}
      >
        {t("catalog.confirmPublication", { action, name })}
      </AdminModal>
      {error && (
        <p className="mt-1 text-[var(--color-error)]" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
