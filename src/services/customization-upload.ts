import "server-only";
import { headers } from "next/headers";
import { currentUserId } from "@/modules/auth/session";
import { guestOwnerForMutation } from "@/modules/customization/guest-owner";
import { Result } from "@/lib/result";
import {
  nativeCheckoutConfig,
  nativeCheckoutRequestAllowed,
} from "@/modules/customization/checkout-mode";
import { buyerUploadScopeSchema } from "@/modules/customization/buyer-upload-image";
import {
  approvedUploadLayer,
  createBuyerUpload,
} from "@/modules/customization/buyer-upload-repository";
import {
  loadVerifiedRichNativePreview,
  validatePreviewSku,
} from "@/modules/customization/published-preview-access";
export async function uploadNativeBuyerImage(form: FormData) {
  let phase: "request" | "design" | "crop" | "store" = "request";
  try {
    const config = nativeCheckoutConfig(),
      user = await currentUserId();
    if (!config || !nativeCheckoutRequestAllowed(config, await headers()))
      return Result.fail("upload_auth");
    const expected = new Set([
      "productId",
      "skuId",
      "revision",
      "designRevision",
      "artworkId",
      "templateId",
      "layerId",
      "file",
      "crop",
    ]);
    for (const key of form.keys())
      if (!expected.has(key) || form.getAll(key).length !== 1) return Result.fail("upload_request");
    const num = (k: string) => Number(form.get(k)),
      scope = buyerUploadScopeSchema.parse({
        productId: num("productId"),
        skuId: num("skuId"),
        designRevision: form.get("designRevision"),
        artworkId: num("artworkId"),
        templateId: num("templateId"),
        layerId: num("layerId"),
      });
    const revision = num("revision");
    if (!Number.isSafeInteger(revision) || revision <= 0) throw Error("Invalid revision");
    phase = "design";
    await validatePreviewSku(scope.productId, scope.skuId);
    const artifact = await loadVerifiedRichNativePreview(scope.productId, revision, scope.skuId);
    const layer = approvedUploadLayer(artifact, scope);
    phase = "crop";
    const mode = Number(
        (layer.property as { imageUpload?: { type?: number } })?.imageUpload?.type ?? 1,
      ),
      rawCrop = form.get("crop");
    if (
      (mode === 2) !== (typeof rawCrop === "string") ||
      (typeof rawCrop === "string" && rawCrop.length > 500)
    )
      throw Error("Invalid crop selection");
    const crop = typeof rawCrop === "string" ? JSON.parse(rawCrop) : undefined;
    const file = form.get("file");
    if (!(file instanceof File) || file.size < 1 || file.size > 8 * 1024 * 1024)
      return Result.fail("upload_size");
    const imageConfig = (
      layer.property as {
        imageUpload?: {
          minimumSize?: { enabled?: boolean; minWidth?: number; minHeight?: number };
        };
      }
    )?.imageUpload;
    const minimum = imageConfig?.minimumSize,
      tools = layer.tools as { width?: number; height?: number };
    phase = "store";
    return Result.ok(
      await createBuyerUpload(
        user ?? (await guestOwnerForMutation(config.mode === "manual")),
        scope,
        Buffer.from(await file.arrayBuffer()),
        crop,
        {
          ...(minimum?.enabled ? { minWidth: minimum.minWidth, minHeight: minimum.minHeight } : {}),
          ...(mode === 2
            ? { aspectWidth: Number(tools?.width), aspectHeight: Number(tools?.height) }
            : {}),
        },
      ),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    // Only allowlisted, non-sensitive reasons reach the browser.
    if (message === "Unsupported image format" || message === "Invalid raster image")
      return Result.fail("upload_format");
    if (
      message === "Image size exceeds limit" ||
      message === "Normalized image exceeds limit" ||
      message === "Image dimensions exceed limit"
    )
      return Result.fail("upload_size");
    if (message === "Invalid crop rectangle" || message === "Crop ratio mismatch")
      return Result.fail("upload_crop");
    if (message === "Minimum source resolution not met") return Result.fail("upload_minimum");
    if (message === "Upload quota exceeded") return Result.fail("upload_quota");
    if (phase === "request") return Result.fail("upload_request");
    if (phase === "design") return Result.fail("upload_design");
    if (phase === "crop") return Result.fail("upload_crop");
    return Result.fail("upload_storage");
  }
}
