import {
  loadVerifiedRichNativePreview,
  previewId,
} from "@/modules/customization/published-preview-access";
import { serveRichNativeAsset } from "@/modules/customization/native-preview-rich";
// The endpoint deliberately remains 404/no-store for rejected assets. Keep
// operational diagnostics bounded and never emit public keys or file URLs.
let nextDiagnosticAt = 0;
const safeFailures: Record<string, string> = {
  "preview stale or disabled": "stale_publication",
  "published snapshot invalid": "invalid_manifest",
  "unapproved asset": "unapproved_asset",
  "asset changed": "asset_integrity",
  "invalid public ID": "invalid_scope",
};
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ productId: string; revision: string; key: string }> },
) {
  let stage = "scope";
  let productId = 0,
    revision = 0;
  try {
    const p = await params;
    productId = previewId(p.productId);
    revision = previewId(p.revision);
    stage = "snapshot";
    const snapshot = await loadVerifiedRichNativePreview(productId, revision);
    stage = "asset";
    const { bytes, mime } = await serveRichNativeAsset(snapshot, p.key);
    stage = "response";
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": mime,
        "Content-Length": String(bytes.length),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  } catch (error) {
    if (process.env.NODE_ENV === "development" && Date.now() >= nextDiagnosticAt) {
      nextDiagnosticAt = Date.now() + 5000;
      const reason =
        error instanceof Error && Object.hasOwn(safeFailures, error.message)
          ? safeFailures[error.message]
          : "unknown";
      console.warn(
        `Native public asset blocked productId=${productId} revision=${revision} stage=${stage} reason=${reason}`,
      );
    }
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
}
