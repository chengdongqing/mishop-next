import { currentUserId } from "@/modules/auth/session";
import { browserEvent, sameOriginRequest } from "@/modules/analytics/event-schema";
import { recordBehavior, analyticsConsentFor } from "@/modules/analytics/behavior";
export async function POST(request: Request) {
  if (!sameOriginRequest(request)) return new Response(null, { status: 403 });
  if (Number(request.headers.get("content-length") || 0) > 2048)
    return new Response(null, { status: 413 });
  const id = await currentUserId();
  if (!id) return new Response(null, { status: 401 });
  try {
    const text = await request.text();
    if (text.length > 2048) return new Response(null, { status: 413 });
    const input = browserEvent.safeParse(JSON.parse(text));
    if (!input.success) return new Response(null, { status: 400 });
    await recordBehavior(id, input.data);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 400 });
  }
}

export async function GET() {
  const id = await currentUserId();
  const enabled = id ? await analyticsConsentFor(id) : false;
  return Response.json({ enabled }, { headers: { "Cache-Control": "no-store" } });
}
