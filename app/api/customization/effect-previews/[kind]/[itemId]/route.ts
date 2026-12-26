import { effectPreviewResponse } from "@/modules/customization/effect-preview-response";
export const runtime = "nodejs";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ kind: string; itemId: string }> },
) {
  const { kind, itemId } = await params;
  if (kind !== "cart" && kind !== "orders")
    return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  return effectPreviewResponse(kind, itemId);
}
