"use client";
import { FormTextarea } from "@/components/ui/form-fields";
import { CollectionSearch, useCollectionNavigation } from "@/components/admin/collection-search";
import AdminSelect from "@/components/admin/admin-select";
import { useAdminT } from "@/i18n/admin/client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reviewUrl } from "./query";
import { EyeIcon, EyeSlashIcon } from "@heroicons/react/24/outline";
import { AdminRowAction, AdminRowActions } from "@/components/admin/row-actions";
import AdminModal from "@/components/admin/admin-modal";
import type { ReviewSearch } from "@/modules/admin/reviews";
import { reviewVisibility } from "./actions";
export function ReviewSearchBar({ view }: { view: ReviewSearch }) {
  const t = useAdminT();
  const navigate = useCollectionNavigation();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <CollectionSearch
        query={view.keyword}
        placeholder={t("ops.review.searchPlaceholder")}
        maxLength={100}
        label={t("ops.review.search")}
        href={(keyword) => reviewUrl(1, { ...view, keyword })}
      />
      <AdminSelect
        label={t("ops.review.rating")}
        value={String(view.rating ?? "")}
        onChange={(rating) =>
          navigate(reviewUrl(1, { ...view, rating: rating ? Number(rating) : undefined }))
        }
        style={{ minWidth: 132 }}
        size="large"
        options={[
          { value: "", label: t("ops.review.allRatings") },
          ...[5, 4, 3, 2, 1].map((r) => ({
            value: String(r),
            label: t("ops.review.stars", { n: r }),
          })),
        ]}
      />
    </div>
  );
}
export function ModerateReview({ id, visible }: { id: number; visible: boolean }) {
  const t = useAdminT();
  const router = useRouter(),
    [open, setOpen] = useState(false),
    [reason, setReason] = useState(""),
    [error, setError] = useState(""),
    [pending, start] = useTransition();
  function save() {
    setError("");
    start(async () => {
      try {
        const r = await reviewVisibility({ id, expected: visible, reason });
        if (!r.ok) {
          setError(r.error);
          return;
        }
        setOpen(false);
        setReason("");
        router.refresh();
      } catch {
        setError(t("ops.review.unconfirmed"));
      }
    });
  }
  const label = visible ? t("ops.review.hideViolation") : t("ops.review.restore");
  return (
    <>
      <AdminRowActions>
        <AdminRowAction
          label={label}
          icon={visible ? <EyeSlashIcon className="size-5" /> : <EyeIcon className="size-5" />}
          onClick={() => {
            setReason("");
            setError("");
            setOpen(true);
          }}
        />
      </AdminRowActions>
      {open && (
        <AdminModal
          open
          title={label}
          width={460}
          maskClosable={false}
          confirmLoading={pending}
          onCancel={() => setOpen(false)}
          onOk={save}
          okText={visible ? t("ops.review.confirmHide") : t("ops.review.confirmRestore")}
          okButtonProps={{ disabled: reason.trim().length < 2, danger: visible }}
        >
          <label className="block text-sm">
            {t("ops.review.reason")}
            <FormTextarea
              rows={3}
              className="mt-2 w-full"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={240}
              placeholder={t("ops.review.reasonHint")}
            />
          </label>
          {error && (
            <p role="alert" className="mt-2 text-sm text-red-600">
              {error}
            </p>
          )}
        </AdminModal>
      )}
    </>
  );
}
