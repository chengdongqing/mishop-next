import { parseDynamicPageId } from "@/modules/products/presentation";
import { readPublicStoryModule } from "@/modules/admin/dynamic-page/public-story";

export const runtime = "nodejs";
export const dynamic = "force-static";
export const revalidate = false;
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string; digest: string }> },
) {
  const { id, digest } = await params;
  const numericId = parseDynamicPageId(id);
  const source = numericId ? await readPublicStoryModule(numericId, digest) : null;
  if (!source) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(source, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
