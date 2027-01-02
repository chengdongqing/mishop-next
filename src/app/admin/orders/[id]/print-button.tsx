"use client";

import { useActionState } from "react";
import { ArrowPathIcon } from "@heroicons/react/24/outline";
import Button from "@/components/ui/button";
import { useAdminT } from "@/i18n/admin/client";
import { printFailureMessage, type PrintFailure } from "@/modules/customization/order-print-errors";
import { generateOrderPrintFiles } from "./print-actions";

export default function PrintButton({
  orderId,
  itemId,
  initialFailure,
  regenerate = false,
}: {
  orderId: number;
  itemId: number;
  initialFailure?: string | null;
  regenerate?: boolean;
}) {
  const t = useAdminT();
  const [result, submit, pending] = useActionState<PrintFailure | null | undefined, FormData>(
    async () => generateOrderPrintFiles(orderId, itemId, regenerate),
    undefined,
  );
  const failure = result === undefined ? initialFailure : result;
  return (
    <form action={submit} className={regenerate ? "inline-flex items-center gap-1" : "space-y-1"}>
      {regenerate ? (
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending}
          title={t("order.regeneratePrintFiles")}
          aria-label={t("order.regeneratePrintFiles")}
          className="inline-flex size-6 shrink-0 items-center justify-center rounded text-primary hover:bg-neutral-100 focus-visible:outline-2 disabled:opacity-50"
        >
          <ArrowPathIcon
            aria-hidden="true"
            className={pending ? "size-4 animate-spin" : "size-4"}
          />
        </button>
      ) : (
        <Button
          type="submit"
          outlined
          size="small"
          loading={pending}
          className="w-max shrink-0 whitespace-nowrap px-3"
        >
          {t("order.generatePrintFiles")}
        </Button>
      )}
      {!pending && failure && (
        <p role="status" className="text-amber-600">
          {printFailureMessage(failure, t)}
        </p>
      )}
    </form>
  );
}
