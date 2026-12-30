"use client";
import { useAdminT } from "@/i18n/admin/client";
import { catalogError } from "@/i18n/admin/catalog-errors";

import { useState, useTransition } from "react";
import { ArrowDownCircleIcon, ArrowUpCircleIcon } from "@heroicons/react/24/outline";
import Button from "@/components/ui/button";
import AdminModal from "@/components/admin/admin-modal";
import { publishProduct } from "./actions";
import styles from "./publication-button.module.css";

export default function PublicationButton({
  id,
  name,
  enabled,
  version,
  disabled = false,
  disabledReason,
  dirty = false,
  onStart,
  onSuccess,
  onFinish,
}: {
  id: number;
  name: string;
  enabled: boolean;
  version?: string;
  disabled?: boolean;
  disabledReason?: string;
  dirty?: boolean;
  onStart?: () => void;
  onSuccess?: (result: { version: string; enabled: boolean }) => void;
  onFinish?: () => void;
}) {
  const t = useAdminT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const action = enabled ? t("catalog.unpublish") : t("catalog.publish");
  return (
    <div className="max-w-48" title={disabledReason}>
      <Button
        type="button"
        className={`h-[38px] w-auto rounded-md px-4 ${enabled ? styles.unpublish : styles.publish}`}
        aria-label={action + name}
        loading={pending}
        disabled={disabled}
        aria-description={disabledReason}
        onClick={() => {
          if (!disabled) setConfirmOpen(true);
        }}
      >
        {!pending &&
          (enabled ? (
            <ArrowDownCircleIcon
              strokeWidth={1.8}
              aria-hidden="true"
              className="me-1.5 size-4 shrink-0"
            />
          ) : (
            <ArrowUpCircleIcon
              strokeWidth={1.8}
              aria-hidden="true"
              className="me-1.5 size-4 shrink-0"
            />
          ))}
        {pending ? t("catalog.submitting") : action}
      </Button>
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
          onStart?.();
          startTransition(async () => {
            try {
              const result = await publishProduct(id, enabled, version);
              if (!result.ok) setError(catalogError(t, result.error));
              else onSuccess?.(result.data);
            } catch {
              setError(t("catalog.publicationUnconfirmed"));
            } finally {
              setConfirmOpen(false);
              onFinish?.();
            }
          });
        }}
      >
        {t("catalog.confirmPublication", { action, name })}
        {dirty && (
          <p className="mt-3 text-sm text-[var(--admin-muted)]">
            {t(enabled ? "catalog.unpublishRetainDraft" : "catalog.publishRetainDraft")}
          </p>
        )}
      </AdminModal>
      {error && (
        <p className="mt-1 text-[var(--color-error)]" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
