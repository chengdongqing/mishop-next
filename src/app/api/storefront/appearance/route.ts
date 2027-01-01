import { readStorefrontAppearance } from "@/modules/storefront/appearance";
export const dynamic = "force-dynamic";

export async function GET() {
  const appearance = await readStorefrontAppearance();
  return Response.json(
    { appearance, serverNow: Date.now() },
    {
      headers: { "Cache-Control": "no-store" },
    },
  );
}
