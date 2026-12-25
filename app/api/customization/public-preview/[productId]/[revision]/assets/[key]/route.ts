import {
  loadVerifiedRichNativePreview,
  previewId,
} from "@/modules/customization/native-preview-public";
import { serveRichNativeAsset } from "@/modules/customization/native-preview-rich";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ productId: string; revision: string; key: string }> },
) {
  try {
    const p = await params,
      snapshot = await loadVerifiedRichNativePreview(previewId(p.productId), previewId(p.revision));
    const { bytes, mime } = await serveRichNativeAsset(snapshot, p.key);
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
  } catch {
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
}
