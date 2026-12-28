import { currentUserId } from "@/modules/auth/session";
import { readOrderPrintFile } from "@/modules/customization/order-print-downloads";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ orderId: string; itemId: string; areaId: string }> },
) {
  try {
    const actor = await currentUserId();
    const { orderId, itemId, areaId } = await params;
    const ids = [orderId, itemId, areaId];
    if (!actor || ids.some((id) => !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))))
      return new Response(null, { status: 404 });
    const file = await readOrderPrintFile(
      actor,
      Number(orderId),
      Number(itemId),
      Number(areaId),
      request.headers,
    );
    if (!file) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(file.bytes), {
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": `attachment; filename="${file.testOnly ? "TEST-" : ""}${file.qualityReview ? "REVIEW-" : ""}order-${orderId}-item-${itemId}-area-${areaId}.png"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
