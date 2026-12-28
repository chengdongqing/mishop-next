"use client";
import { useState, type ReactNode } from "react";
import { TrashIcon } from "@heroicons/react/24/outline";
import AdminMoreActions from "@/components/admin/more-actions";
import AdminModal from "@/components/admin/admin-modal";
import { AdminRowActions } from "@/components/admin/row-actions";
import { useAdminT } from "@/i18n/admin/client";
import { updateTaxonomy } from "./actions";
export default function TaxonomyActions({
  kind,
  id,
  name,
  children,
}: {
  kind: "category" | "label";
  id: number;
  name: string;
  children: ReactNode;
}) {
  const t = useAdminT();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  return (
    <AdminRowActions>
      {children}
      <AdminMoreActions
        items={[
          {
            key: "delete",
            label: t("common.delete"),
            danger: true,
            icon: <TrashIcon className="size-4" />,
            onClick: () => {
              setError("");
              setOpen(true);
            },
          },
        ]}
      />
      {open && (
        <AdminModal
          open
          title={t("common.delete")}
          okText={t("common.delete")}
          okButtonProps={{ danger: true }}
          onCancel={() => setOpen(false)}
          onOk={async () => {
            try {
              const result = await updateTaxonomy({ action: "delete", kind, id });
              if (result.ok) setOpen(false);
              else setError(result.error);
            } catch {
              setError(t("ops.save.unconfirmed"));
            }
          }}
        >
          <p>{name}</p>
          {error && <p role="alert">{error}</p>}
        </AdminModal>
      )}
    </AdminRowActions>
  );
}
