"use client";

import { TrashIcon, PencilSquareIcon, EyeIcon } from "@heroicons/react/24/outline";
import { Switch, Tooltip } from "antd";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import AdminMoreActions from "@/components/admin/more-actions";
import AdminModal from "@/components/admin/admin-modal";
import { catalogError } from "@/i18n/admin/catalog-errors";
import { removeCatalogDraft } from "../actions";
import { useAdminT } from "@/i18n/admin/client";
import { AdminRowActions, AdminRowAction } from "@/components/admin/row-actions";
import PublicationButton from "../publication-button";

/** The same publishing guard is retained for both the list and detail editor. */
export function ProductPublicationStatus({
  id,
  detailHref,
  name,
  enabled,
  canPublish,
}: {
  id: number;
  detailHref: string;
  name: string;
  enabled: boolean;
  canPublish: boolean;
}) {
  const t = useAdminT();
  const router = useRouter();
  if (enabled && canPublish) {
    return <PublicationButton id={id} name={name} enabled display="switch" />;
  }
  return (
    <Tooltip
      title={
        canPublish
          ? t("catalog.reviewPublish")
          : t(enabled ? "catalog.published" : "catalog.unpublished")
      }
    >
      <span className="inline-flex">
        <Switch
          checked={enabled}
          disabled={!canPublish}
          aria-label={t(enabled ? "catalog.published" : "catalog.reviewPublish") + " " + name}
          onChange={() => {
            if (canPublish) router.push(detailHref, { scroll: false });
          }}
        />
      </span>
    </Tooltip>
  );
}

export default function ProductListActions({
  id,
  detailHref,
  name,
  enabled,
  canDelete,
}: {
  id: number;
  detailHref: string;
  name: string;
  enabled: boolean;
  canDelete: boolean;
}) {
  const t = useAdminT();
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  return (
    <AdminRowActions>
      <AdminRowAction
        label={t("common.edit")}
        href={detailHref}
        onClick={(event) => {
          if (
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey ||
            event.button !== 0
          )
            return;
          event.preventDefault();
          router.push(detailHref, { scroll: false });
        }}
        icon={<PencilSquareIcon className="size-[18px] shrink-0" aria-hidden="true" />}
      />
      {enabled && (
        <AdminRowAction
          label={t("catalog.storePreview")}
          href={"/products/" + id + "/buy"}
          target="_blank"
          rel="noopener noreferrer"
          icon={<EyeIcon className="size-[18px] shrink-0" aria-hidden="true" />}
        />
      )}
      {canDelete && (
        <AdminMoreActions
          items={[
            {
              key: "delete",
              icon: <TrashIcon className="size-4 shrink-0" aria-hidden="true" />,
              label: t("common.delete"),
              danger: true,
              disabled: enabled,
              onClick: () => {
                setError("");
                setConfirm(true);
              },
            },
          ]}
        />
      )}
      {confirm && (
        <AdminModal
          open
          title={t("common.delete")}
          width={420}
          okText={t("common.delete")}
          okButtonProps={{ danger: true }}
          maskClosable={false}
          onCancel={() => setConfirm(false)}
          onOk={async () => {
            const result = await removeCatalogDraft(id, name);
            if (!result.ok) {
              setError(catalogError(t, result.error));
              return;
            }
            setConfirm(false);
            router.refresh();
          }}
        >
          <p>{t("catalog.confirmDeleteDraft", { name })}</p>
          {error && (
            <p role="alert" className="mt-2 text-sm text-red-700">
              {error}
            </p>
          )}
        </AdminModal>
      )}
    </AdminRowActions>
  );
}

export function ProductListPosition() {
  useEffect(() => {
    const anchor = window.location.hash.slice(1);
    if (!/^product-\d+$/.test(anchor)) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById(anchor)?.scrollIntoView({ block: "center", inline: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return null;
}
