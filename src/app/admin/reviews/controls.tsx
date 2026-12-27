"use client";
import { FormTextarea } from "@/components/ui/form-fields";
import { AdminQueryField, AdminQueryActions } from "@/components/admin/search-icon";
import AdminSelect from "@/components/admin/admin-select";
import { useAdminT } from "@/i18n/admin/client";
import { useState, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import Form from "next/form";
import Button from "@/components/ui/button";
import type { ReviewSearch } from "@/modules/admin/reviews";
import { reviewVisibility } from "./actions";
export function ReviewSearchBar({ view }: { view: ReviewSearch }) {
  const t = useAdminT();
  const router = useRouter(),
    input = useRef<HTMLInputElement>(null);
  return (
    <Form action="/admin/reviews" scroll={false} className="flex flex-wrap gap-3">
      {view.visible !== undefined && (
        <input type="hidden" name="visible" value={view.visible ? "1" : "0"} />
      )}
      <AdminQueryField
        inputRef={input}
        query={view.keyword}
        placeholder={t("ops.review.searchPlaceholder")}
        maxLength={100}
        label={t("ops.review.search")}
        submitLabel={t("ops.filter")}
      />
      <AdminSelect
        name="rating"
        label={t("ops.review.rating")}
        defaultValue={String(view.rating ?? "")}
        key={view.rating}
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
      <AdminQueryActions
        inputRef={input}
        onReset={() => router.push("/admin/reviews", { scroll: false })}
      />
    </Form>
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
  return (
    <div>
      <Button
        type="button"
        outlined
        gray
        size="small"
        className="w-auto px-3"
        onClick={() => setOpen((v) => !v)}
      >
        {visible ? t("ops.review.hideViolation") : t("ops.review.restore")}
      </Button>
      {open && (
        <div className="mt-3 rounded-lg bg-neutral-50 p-3">
          <label className="text-sm block">
            {t("ops.review.reason")}
            <FormTextarea
              rows={2}
              className="block w-full mt-1 p-2 border rounded border-neutral-300"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={240}
              placeholder={t("ops.review.reasonHint")}
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <div className="mt-2 flex gap-2">
            <Button
              size="small"
              className="w-auto px-3"
              type="button"
              loading={pending}
              disabled={reason.trim().length < 2}
              onClick={save}
            >
              {visible ? t("ops.review.confirmHide") : t("ops.review.confirmRestore")}
            </Button>
            <Button
              size="small"
              outlined
              gray
              className="w-auto px-3"
              type="button"
              disabled={pending}
              onClick={() => setOpen(false)}
            >
              {t("common.cancel")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
