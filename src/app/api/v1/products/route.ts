import { supportedLocales } from "@/i18n/locales";
import { ProductOrderBy } from "@/enums/product";
import { searchProducts } from "@/modules/products/read";
import { z } from "zod";

const query = z.strictObject({
  locale: z.enum(supportedLocales).optional(),
  q: z.string().trim().max(100).optional(),
  categoryId: z
    .string()
    .regex(/^[1-9]\d{0,9}$/)
    .transform(Number)
    .optional(),
  onlyAvailable: z.enum(["0", "1"]).optional(),
  orderBy: z.enum(ProductOrderBy).optional(),
  page: z
    .string()
    .regex(/^[1-9]\d{0,2}$/)
    .transform(Number)
    .pipe(z.number().max(500))
    .optional(),
});
import { apiHeaders, requestOriginAllowed } from "@/services/mobile-api/http";
export { preflight as OPTIONS } from "@/services/mobile-api/http";

export async function GET(request: Request) {
  const headers = apiHeaders(request);
  headers.set("Cache-Control", "no-store");
  if (!requestOriginAllowed(request))
    return Response.json({ error: "origin_not_allowed" }, { status: 403, headers });
  const params = new URL(request.url).searchParams;
  const input = query.safeParse(Object.fromEntries(params));
  if (!input.success || params.size !== new Set(params.keys()).size)
    return Response.json({ error: "invalid_query" }, { status: 400, headers });

  const { q, categoryId, onlyAvailable, orderBy, page, locale } = input.data;
  try {
    const result = await searchProducts({
      keyword: q,
      locale,
      categoryId,
      onlyAvailable: onlyAvailable === "1",
      orderBy,
      page,
      size: 20,
    });
    return Response.json(
      {
        page: result.page,
        pageSize: result.size,
        totalPages: result.pages,
        total: result.total,
        searchDegraded: result.searchDegraded,
        items: result.data.map(
          ({ id, slug, name, price, originalPrice, pictureUrls, availability }) => ({
            id,
            slug: slug ?? null,
            name,
            price,
            originalPrice: originalPrice ?? null,
            pictureUrls,
            availability,
          }),
        ),
      },
      { headers },
    );
  } catch {
    return Response.json({ error: "catalog_unavailable" }, { status: 503, headers });
  }
}
