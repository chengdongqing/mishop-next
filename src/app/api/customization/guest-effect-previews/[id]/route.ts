import { currentUserId } from "@/modules/auth/session";
import { readGuestOwner } from "@/modules/customization/guest-owner";
import { readGuestEffectPreview } from "@/modules/cart/guest-native-cart";

export const runtime = "nodejs";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (await currentUserId()) return new Response(null, { status: 404 });
    const owner = await readGuestOwner();
    if (!owner) return new Response(null, { status: 404 });
    const bytes = await readGuestEffectPreview(owner, (await params).id);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
