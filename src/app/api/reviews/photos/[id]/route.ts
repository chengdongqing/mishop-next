import { currentUserId } from "@/modules/auth/session";
import { readReviewPhoto } from "@/modules/reviews/photo-media";
import { apiHeaders, requestOriginAllowed, resolvePrincipal } from "@/services/mobile-api/http";
export { preflight as OPTIONS } from "@/services/mobile-api/http";
export const runtime = "nodejs";
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const headers = apiHeaders(request);
    let viewer: number | undefined;
    if (request.headers.has("authorization") || request.headers.has("x-mishop-session")) {
      if (!requestOriginAllowed(request)) return new Response(null, { status: 403, headers });
      const principal = await resolvePrincipal(request);
      if (!principal) return new Response(null, { status: 401, headers });
      viewer = principal.userId;
    } else viewer = (await currentUserId()) ?? undefined;
    const bytes = await readReviewPhoto((await params).id, viewer);
    headers.set("Content-Type", "image/webp");
    return bytes
      ? new Response(new Uint8Array(bytes), {
          headers,
        })
      : new Response(null, { status: 404, headers: apiHeaders(request) });
  } catch {
    return new Response(null, { status: 404, headers: apiHeaders(request) });
  }
}
