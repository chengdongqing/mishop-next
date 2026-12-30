import { requireCatalogReader } from "@/modules/admin/catalog";
import {
  previewBridgeCsp,
  previewBridgeDocument,
} from "@/modules/admin/dynamic-page/preview-bridge";
export async function GET() {
  const reader = await requireCatalogReader("/admin/products/dynamic-details");
  if (!reader.canReadCatalog || !reader.canEditCatalog) return new Response(null, { status: 403 });
  return new Response(previewBridgeDocument, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": previewBridgeCsp,
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
