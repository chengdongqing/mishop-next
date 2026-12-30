import { Result } from "@/lib/result";
import { acquireBuyerUploadLease } from "@/modules/customization/buyer-upload-admission";
import { uploadNativeBuyerImage } from "@/services/customization-upload";
import {
  nativeCheckoutConfig,
  nativeCheckoutRequestAllowed,
} from "@/modules/customization/checkout-mode";

export const runtime = "nodejs";
const maxRequestBytes = 9 * 1024 * 1024;
function response(result: unknown, status = 200) {
  return Response.json(result, {
    status,
    headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
/** Keep cookie-setting mutations outside the Server Action/RSC transport.
 * The browser's active product form is not refreshed on the first guest upload.
 * Validate origin and bound multipart input before parsing or storing any data. */
export async function POST(request: Request) {
  if (!nativeCheckoutRequestAllowed(nativeCheckoutConfig(), request.headers))
    return response(Result.fail("upload_auth"), 403);
  const contentType = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data\s*;/i.test(contentType) || !request.body)
    return response(Result.fail("upload_request"), 400);
  const length = Number(request.headers.get("content-length") ?? 0);
  if (!Number.isSafeInteger(length) || length < 0 || length > maxRequestBytes)
    return response(Result.fail("upload_size"), 413);
  let release: Awaited<ReturnType<typeof acquireBuyerUploadLease>>;
  try {
    release = await acquireBuyerUploadLease();
  } catch {
    return response(Result.fail("upload_storage"), 503);
  }
  if (!release) return response(Result.fail("upload_quota"), 429);
  const reader = request.body.getReader();
  let timedOut = false;
  // Explicit deadline independently of whether the client supplied Content-Length.
  const timer = setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => {});
  }, 20_000);
  try {
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxRequestBytes) {
        await reader.cancel();
        return response(Result.fail("upload_size"), 413);
      }
      chunks.push(new Uint8Array(value));
    }
    if (timedOut) return response(Result.fail("upload_request"), 408);
    const form = await new Response(new Blob(chunks), {
      headers: { "Content-Type": contentType },
    }).formData();
    const result = await uploadNativeBuyerImage(form);
    const status = result.ok
      ? 200
      : result.error === "upload_quota"
        ? 429
        : result.error === "upload_auth"
          ? 403
          : result.error === "upload_size"
            ? 413
            : result.error === "upload_storage"
              ? 503
              : 400;
    return response(result, status);
  } catch {
    return response(Result.fail("upload_request"), 400);
  } finally {
    clearTimeout(timer);
    await release().catch(() => {});
  }
}
