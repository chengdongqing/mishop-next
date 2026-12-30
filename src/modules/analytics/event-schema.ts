import { z } from "zod";
import { isStaticCatalogPath } from "@/modules/storefront/locale-path";

// 只允许非敏感商城路径，不接受查询词、支付单号、用户输入或账户详情路径。
export function analyticsPage(path: string): string | null {
  if (["/", "/search", "/cart", "/cart/checkout", "/videos", "/orders"].includes(path)) return path;
  if (!path.startsWith("/products/") || !isStaticCatalogPath(path)) return null;
  const [, , product, tab] = path.split("/");
  // A dynamic detail tab is another view of its product. Attribute it
  // to that product's root without persisting arbitrary author-entered slug
  // text, exceeding the page column limit, or altering the predefined event paths.
  return !tab || ["buy", "specs", "reviews"].includes(tab) ? path : "/products/" + product;
}
const page = z
  .string()
  // Maximum structurally valid input: /products/ + 100 + / + 64.
  // Stored output never exceeds 160 and may not include query/fragment data.
  .max(175)
  .transform((path, context) => {
    const normalized = analyticsPage(path);
    if (normalized === null) {
      context.addIssue({ code: "custom", message: "Invalid public analytics path" });
      return z.NEVER;
    }
    return normalized;
  });
const key = z.uuid();
export const browserEvent = z.discriminatedUnion("eventType", [
  z.object({ eventKey: key, eventType: z.literal("page_view"), page }),
  // Never persist the raw query, URL parameters or a hash of the query.
  z.strictObject({ eventKey: key, eventType: z.literal("search"), page: z.literal("/search") }),
  z.object({
    eventKey: key,
    eventType: z.literal("dwell"),
    page,
    durationSeconds: z.number().int().min(1).max(120),
  }),
  z.strictObject({
    eventKey: key,
    eventType: z.literal("search_result_click"),
    page: page.refine((path) => path.startsWith("/products/")),
  }),
  z.object({
    eventKey: key,
    eventType: z.literal("product_click"),
    page: page.refine((path) => path.startsWith("/products/")),
  }),
]);
export type BrowserEvent = z.infer<typeof browserEvent>;
export type BehaviorEvent =
  | BrowserEvent
  | { eventKey: string; eventType: "add_to_cart"; skuId: number; quantity: number };

export function sameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  const fetchSite = request.headers.get("sec-fetch-site");
  if (!origin || (fetchSite && fetchSite !== "same-origin")) return false;
  try {
    const parsed = new URL(origin);
    return (
      ["http:", "https:"].includes(parsed.protocol) &&
      (parsed.origin === new URL(request.url).origin || parsed.host === host)
    );
  } catch {
    return false;
  }
}
