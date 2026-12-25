import { previewId } from "@/modules/customization/native-preview-public";
import { readPublishedNativeRecord } from "@/modules/customization/public-product";
import {
  serveNativeMockupAsset,
  verifyNativeMockupAssets,
} from "@/modules/customization/native-mockup-publication";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ productId: string; revision: string; key: string }> },
) {
  try {
    const p = await params,
      productId = previewId(p.productId),
      revision = previewId(p.revision);
    const record = await readPublishedNativeRecord(productId);
    if (
      !record?.current ||
      record.product.id !== productId ||
      record.revision !== revision ||
      record.publishedRevision !== revision
    )
      throw Error("stale mockup");
    const assets = verifyNativeMockupAssets(record.presentation.mockups ?? [], record.mockupAssets);
    const { bytes, mime } = await serveNativeMockupAsset(assets, p.key);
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
