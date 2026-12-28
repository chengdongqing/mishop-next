import { readStorefrontAppearance } from "@/modules/storefront/appearance";
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(
    { appearance: await readStorefrontAppearance(), serverNow: Date.now() },
    {
      headers: { "Cache-Control": "no-store" },
    },
  );
}
