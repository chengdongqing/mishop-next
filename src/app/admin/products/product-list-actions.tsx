"use client";

import { TrashIcon, PencilSquareIcon, EyeIcon } from "@heroicons/react/24/outline";
import PublicationSwitch from "@/components/admin/publication-switch";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import AdminMoreActions from "@/components/admin/more-actions";
import AdminModal from "@/components/admin/admin-modal";
import { catalogError } from "@/i18n/admin/catalog-errors";
import { publishProduct, removeCatalogDraft } from "../actions";
import { useAdminT } from "@/i18n/admin/client";
import { AdminRowActions, AdminRowAction } from "@/components/admin/row-actions";
import { reviewProduct } from "./publication-review";

type Review = Awaited<ReturnType<typeof reviewProduct>>;
export function ProductPublicationStatus({
  id,
  name,
  enabled,
  canPublish,
}: {
  id: number;
  name: string;
  enabled: boolean;
  canPublish: boolean;
}) {
  const t = useAdminT();
  const [review, setReview] = useState<Review>();
  const request = useRef(0);
  async function prepare() {
    if (enabled || !canPublish) return;
    const current = ++request.current;
    setReview(undefined);
    try {
      const result = await reviewProduct(id);
      if (current === request.current) setReview(result);
    } catch {
      if (current === request.current) setReview({ ok: false, error: t("common.error") });
    }
  }
  const data = review?.ok ? review.data : undefined;
  return (
    <PublicationSwitch
      name={(!enabled && data?.name) || name}
      enabled={enabled}
      disabled={!canPublish}
      action={
        canPublish
          ? t(enabled ? "catalog.unpublish" : "catalog.publish")
          : t(enabled ? "catalog.published" : "catalog.unpublished")
      }
      unconfirmed={t("catalog.publicationUnconfirmed")}
      onOpen={prepare}
      ready={enabled || !!data}
      submit={async () => {
        const result = await publishProduct(id, enabled, enabled ? undefined : data?.version);
        return result.ok ? undefined : catalogError(t, result.error);
      }}
    >
      {!enabled &&
        (!review ? (
          <p role="status">{t("common.loading")}</p>
        ) : !review.ok ? (
          <p role="alert" className="mt-2 text-red-600">
            {catalogError(t, review.error)}
          </p>
        ) : (
          <ul className="mt-3 max-h-[40vh] divide-y divide-neutral-200 overflow-y-auto text-sm">
            {review.data.variants.map((sku) => (
              <li key={sku.id} className="flex flex-wrap justify-between gap-2 py-2">
                <bdi className="wrap-anywhere">{sku.name}</bdi>
                <span className="tabular-nums">
                  <bdi>¥{sku.price}</bdi> · {t("catalog.stock")} {sku.stocks}
                </span>
              </li>
            ))}
          </ul>
        ))}
    </PublicationSwitch>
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
