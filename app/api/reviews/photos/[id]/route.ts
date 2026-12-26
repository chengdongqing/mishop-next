import { currentUserId } from "@/modules/auth/session";
import { readReviewPhoto } from "@/modules/reviews/photo-media";
export const runtime = "nodejs";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const bytes = await readReviewPhoto((await params).id, (await currentUserId()) ?? undefined);
    return bytes
      ? new Response(new Uint8Array(bytes), {
          headers: {
            "Content-Type": "image/webp",
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
          },
        })
      : new Response(null, { status: 404 });
  } catch {
    return new Response(null, { status: 404 });
  }
}
