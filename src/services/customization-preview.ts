"use server";
import { headers } from "next/headers";
import {
  loadVerifiedRichNativePreview,
  previewId,
  validatePreviewSku,
} from "@/modules/customization/published-preview-access";
import { currentUserId } from "@/modules/auth/session";
import { readGuestOwner } from "@/modules/customization/guest-owner";
import { resolveBuyerUploadDescriptors } from "@/modules/customization/buyer-upload-repository";
import { validateRichNativeSelection } from "@/modules/customization/native-preview-rich";
/** Anonymous public preview validation only; never writes orders or production. */
export async function validateNativePreviewAction(
  productIdInput: unknown,
  revisionInput: unknown,
  input: unknown,
) {
  try {
    const h = await headers(),
      origin = h.get("origin"),
      host = h.get("host");
    if (
      !origin ||
      !host ||
      new URL(origin).host !== host ||
      (h.get("x-forwarded-proto") &&
        new URL(origin).protocol !== h.get("x-forwarded-proto") + ":") ||
      h.get("sec-fetch-site") === "cross-site"
    )
      throw Error("invalid origin");
    const body = JSON.stringify(input);
    if (!body || Buffer.byteLength(body) > 110000) throw Error("too large");
    const parsed = JSON.parse(body);
    if (!parsed || Object.keys(parsed).sort().join(",") !== "selection,skuId")
      throw Error("invalid body");
    if (
      !(typeof productIdInput === "number" || typeof productIdInput === "string") ||
      !(typeof revisionInput === "number" || typeof revisionInput === "string")
    )
      throw Error("invalid ids");
    const productId = previewId(String(productIdInput)),
      revision = previewId(String(revisionInput));
    await validatePreviewSku(productId, parsed.skuId);
    const snapshot = await loadVerifiedRichNativePreview(productId, revision, parsed.skuId);
    const selection = validateRichNativeSelection(snapshot, parsed.selection);
    if (
      selection.designs.some((d) => d.answers.some((a) => typeof a.value?.uploadId === "string"))
    ) {
      const userId = (await currentUserId()) ?? undefined;
      await resolveBuyerUploadDescriptors(
        userId,
        snapshot,
        parsed.skuId,
        selection,
        userId ? undefined : await readGuestOwner(),
      );
    }
    return {
      ok: true as const,
      previewOnly: true as const,
      checkoutAllowed: false as const,
      designRevision: snapshot.digest,
    };
  } catch {
    return { ok: false as const, message: "所选定制内容无效、版本已变更或该选项暂不支持验证。" };
  }
}
