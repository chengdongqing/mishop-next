import { readArtworkEngine, readStorefrontAppearance } from "@/modules/storefront/appearance";
export const dynamic = "force-dynamic";

export async function GET() {
  const [appearance, artworkEngine] = await Promise.all([
    readStorefrontAppearance(),
    readArtworkEngine(),
  ]);
  return Response.json(
    { appearance, artworkEngine, serverNow: Date.now() },
    {
      headers: { "Cache-Control": "no-store" },
    },
  );
}
