import { effectPreviewResponse } from "@/modules/customization/effect-preview-response";
export const runtime = "nodejs";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ orderId: string; itemId: string }> },
) {
  const { orderId, itemId } = await params;
  return effectPreviewResponse("admin", itemId, orderId);
}
