import { currentUserId } from "@/modules/auth/session";
import { readEffectPreview } from "./effect-preview-repository";
const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
};
export async function effectPreviewResponse(
  kind: "cart" | "orders" | "admin",
  item: string,
  order?: string,
) {
  const notFound = () => new Response(null, { status: 404, headers: privateHeaders });
  try {
    const user = await currentUserId(),
      itemId = Number(item),
      orderId = order === undefined ? undefined : Number(order);
    if (
      !user ||
      !/^[1-9]\d*$/.test(item) ||
      !Number.isSafeInteger(itemId) ||
      (kind === "admin" && (!order || !/^[1-9]\d*$/.test(order) || !Number.isSafeInteger(orderId)))
    )
      return notFound();
    const bytes = await readEffectPreview(kind, user, itemId, orderId);
    if (!bytes) return notFound();
    return new Response(new Uint8Array(bytes), {
      headers: { ...privateHeaders, "Content-Type": "image/webp", "Content-Disposition": "inline" },
    });
  } catch {
    return notFound();
  }
}
