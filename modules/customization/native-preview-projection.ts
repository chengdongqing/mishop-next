import { createHash } from "node:crypto";
import { projectPodCampaign, type PodProjection } from "@/modules/pod/adapter";

type RawDesign = { id: number; payload: unknown };
const record = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
function stable(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  if (value !== null && typeof value === "object") {
    const object = record(value);
    return (
      "{" +
      Object.keys(object)
        .sort()
        .map((key) => JSON.stringify(key) + ":" + stable(object[key]))
        .join(",") +
      "}"
    );
  }
  return JSON.stringify(value) ?? "null";
}
export function nativeSourceDigest(product: { id: number; name: string }, designs: RawDesign[]) {
  return createHash("sha256").update(stable({ product, designs })).digest("hex");
}
/** In-memory adapter only; no legacy campaign/product records are produced or fetched.
 * Expose sanitized supported preview data, NEVER the raw editor document, private
 * media URLs, unapproved fonts, or a checkout-ready snapshot. */
export function projectNativePreview(
  product: { id: number; name: string },
  designs: RawDesign[],
): { ok: true; projection: PodProjection; digest: string } | { ok: false; message: string } {
  if (!designs.length) return { ok: false, message: "请先关联至少一个设计" };
  const printAreas = [];
  for (const source of designs) {
    const raw = record(source.payload);
    if (Number(raw.id) !== source.id) return { ok: false, message: "设计编号与数据不匹配" };
    printAreas.push({
      artworkId: source.id,
      width: raw.width,
      height: raw.high,
      artwork: {
        id: source.id,
        name: raw.name,
        width: raw.width,
        height: raw.high,
        published: true,
        document: {
          version: 1,
          templates: raw.templates,
          planConfig: raw.plan_config,
          imagePool: raw.img_pool,
          simpleTemplates: raw.simple_templates,
        },
        resources: Array.isArray(raw.clipart_categories)
          ? raw.clipart_categories.filter((item) => typeof item === "object" && item !== null)
          : [],
      },
    });
  }
  const result = projectPodCampaign(
    {
      id: product.id,
      name: product.name,
      published: true,
      products: [{ productId: product.id, product: { id: product.id, enabled: true }, printAreas }],
    },
    product.id,
  );
  if (!result.ok) return { ok: false, message: result.message };
  return {
    ok: true,
    digest: nativeSourceDigest(product, designs),
    projection: {
      ...result.projection,
      purchasable: false,
      limitations: ["此为商城内置定制预览，尚未开放定制下单。", "设计示意图不是正式印刷文件。"],
    },
  };
}
