import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { requireCatalogReader } from "@/modules/admin/catalog";

export const runtime = "nodejs";

// Fixed compiler/runtime bytes only; no user source is sent here or evaluated
// server-side. The editor itself lives within the product detail document.
export async function GET() {
  const reader = await requireCatalogReader("/admin/products");
  if (!reader.canReadCatalog || !reader.canEditCatalog) return new Response(null, { status: 403 });
  try {
    const assets = await readFile(resolve("scripts/dist/dynamic-page-editor/assets.json"), "utf8");
    return new Response(assets, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
