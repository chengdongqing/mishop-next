"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { currentUserId } from "@/modules/auth/session";
import {
  manualCheckoutOrigin,
  nativeCheckoutRequestAllowed,
} from "@/modules/customization/checkout-mode";
import { localTestPrintMutation } from "@/modules/customization/order-print-policy";
import type { PrintFailure } from "@/modules/customization/order-print-errors";
import { nativePrintFailure, runNativePrintJob } from "@/modules/customization/native-print-jobs";

let generating = false;

export async function generateOrderPrintFiles(
  orderId: number,
  itemId: number,
  regenerate = false,
): Promise<PrintFailure | null> {
  const actor = await currentUserId();
  const origin = manualCheckoutOrigin();
  const request = await headers();
  if (typeof regenerate !== "boolean") return "request";
  if (generating) return "busy";
  if (!actor) return "permission";
  if (
    !(
      localTestPrintMutation(request) ||
      (origin && nativeCheckoutRequestAllowed({ mode: "manual", origin }, request))
    ) ||
    ![orderId, itemId].every((id) => Number.isSafeInteger(id) && id > 0)
  )
    return "request";
  generating = true;
  try {
    await runNativePrintJob(orderId, itemId, actor, request, regenerate);
    return null;
  } catch (error) {
    return nativePrintFailure(error);
  } finally {
    generating = false;
    revalidatePath(`/admin/orders/${orderId}`);
  }
}
