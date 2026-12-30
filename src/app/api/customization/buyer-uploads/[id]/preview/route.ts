import { currentUserId } from "@/modules/auth/session";
import { readGuestOwner } from "@/modules/customization/guest-owner";
import { uploadIdSchema } from "@/modules/customization/buyer-upload-image";
import { readBuyerPreview } from "@/modules/customization/buyer-upload-repository";
export const runtime = "nodejs";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = (await currentUserId()) ?? (await readGuestOwner()),
      id = uploadIdSchema.safeParse((await params).id);
    if (!user || !id.success) return new Response(null, { status: 404 });
    const bytes = await readBuyerPreview(user, id.data);
    if (!bytes) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
