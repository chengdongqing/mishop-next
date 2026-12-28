"use client";

import { useActionState } from "react";
import Button from "@/components/ui/button";
import { useAdminT } from "@/i18n/admin/client";
import { printFailureMessage, type PrintFailure } from "@/modules/customization/order-print-errors";
import { generateOrderPrintFiles } from "./print-actions";

export default function PrintButton({
  orderId,
  itemId,
  initialFailure,
}: {
  orderId: number;
  itemId: number;
  initialFailure?: string | null;
}) {
  const t = useAdminT();
  const [result, submit, pending] = useActionState<PrintFailure | null | undefined, FormData>(
    async () => generateOrderPrintFiles(orderId, itemId),
    undefined,
  );
  const failure = result === undefined ? initialFailure : result;
  return (
    <form action={submit} className="space-y-1">
      <Button
        type="submit"
        outlined
        size="small"
        loading={pending}
        className="w-max shrink-0 whitespace-nowrap px-3"
      >
        {t("order.generatePrintFiles")}
      </Button>
      {!pending && failure && (
        <p role="status" className="text-amber-600">
          {printFailureMessage(failure, t)}
        </p>
      )}
    </form>
  );
}
