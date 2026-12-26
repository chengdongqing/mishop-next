"use server";
import { headers } from "next/headers";
import { currentUserId } from "@/modules/auth/session";
import { Result } from "@/lib/result";
import {
  nativeCheckoutConfig,
  nativeCheckoutRequestAllowed,
} from "@/modules/customization/checkout-readiness";
import { buyerUploadScopeSchema } from "@/modules/customization/buyer-upload-image";
import {
  approvedUploadLayer,
  createBuyerUpload,
} from "@/modules/customization/buyer-upload-server";
import {
  loadVerifiedRichNativePreview,
  validatePreviewSku,
} from "@/modules/customization/native-preview-public";
export async function uploadNativeBuyerImage(form: FormData) {
  try {
    const config = nativeCheckoutConfig(),
      user = await currentUserId();
    if (!user || !config || !nativeCheckoutRequestAllowed(config, await headers()))
      return Result.fail("请登录并使用本地定制页面上传图片");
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
      if (!expected.has(key) || form.getAll(key).length !== 1) return Result.fail("图片参数无效");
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
    await validatePreviewSku(scope.productId, scope.skuId);
    const artifact = await loadVerifiedRichNativePreview(scope.productId, revision, scope.skuId);
    const layer = approvedUploadLayer(artifact, scope);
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
      throw Error("Invalid image");
    const imageConfig = (
      layer.property as {
        imageUpload?: {
          minimumSize?: { enabled?: boolean; minWidth?: number; minHeight?: number };
        };
      }
    )?.imageUpload;
    const minimum = imageConfig?.minimumSize,
      tools = layer.tools as { width?: number; height?: number };
    return Result.ok(
      await createBuyerUpload(user, scope, Buffer.from(await file.arrayBuffer()), crop, {
        ...(minimum?.enabled ? { minWidth: minimum.minWidth, minHeight: minimum.minHeight } : {}),
        ...(mode === 2
          ? { aspectWidth: Number(tools?.width), aspectHeight: Number(tools?.height) }
          : {}),
      }),
    );
  } catch {
    return Result.fail("图片上传失败，请选择有效的PNG、JPEG或WebP图片并核对裁剪及尺寸");
  }
}
