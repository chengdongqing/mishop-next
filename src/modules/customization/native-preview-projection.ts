import { z } from "zod";
import { createHash } from "node:crypto";
import { projectPodCampaign, type PodProjection } from "@/modules/pod/simple-customization-preview";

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

// New simple-only previews receive an immutable snapshot too. Historical null
// snapshots cannot be reconstructed after edits and therefore remain fail closed.
const positiveId = z.number().int().positive().safe();
const finite = z.number().finite().min(-1_000_000).max(1_000_000);
const hex64 = z.string().regex(/^[a-f0-9]{64}$/);
const text = z.string().max(4000);
const color = z.string().regex(/^(?:#[0-9a-fA-F]{3,8}|transparent)$/);
const simpleProjection = z
  .object({
    version: z.literal(1),
    campaignId: positiveId,
    podProductId: positiveId,
    designRevision: hex64,
    title: text,
    purchasable: z.literal(false),
    limitations: z.array(text).max(20),
    fields: z
      .array(
        z
          .object({
            key: text,
            label: text,
            kind: z.enum(["text", "choice"]),
            required: z.boolean(),
            defaultValue: text,
            maxLength: z.number().int().nonnegative().max(4000).optional(),
            allowEmoji: z.boolean().optional(),
            options: z
              .array(z.object({ value: text, label: text }).strict())
              .max(1500)
              .optional(),
          })
          .strict(),
      )
      .max(500),
    designs: z
      .array(
        z
          .object({
            artworkId: positiveId,
            templateId: positiveId,
            name: text,
            width: finite.positive(),
            height: finite.positive(),
            layers: z
              .array(
                z
                  .object({
                    id: text,
                    kind: z.enum(["text", "color"]),
                    left: finite,
                    top: finite,
                    width: finite.nonnegative(),
                    height: finite.nonnegative(),
                    angle: finite,
                    originX: z.enum(["left", "center"]),
                    originY: z.enum(["top", "center"]),
                    opacity: z.number().min(0).max(1),
                    fieldKey: text.optional(),
                    text: text.optional(),
                    fill: color.optional(),
                    fontSize: finite.nonnegative().optional(),
                    fontFamily: z
                      .string()
                      .max(200)
                      .refine((v) =>
                        Array.from(v).every(
                          (c) =>
                            c.charCodeAt(0) >= 32 &&
                            ![34, 39, 59, 92, 123, 125].includes(c.charCodeAt(0)),
                        ),
                      )
                      .optional(),
                    align: z.enum(["left", "center", "right"]).optional(),
                  })
                  .strict(),
              )
              .max(500),
          })
          .strict(),
      )
      .min(1)
      .max(50),
  })
  .strict();
const simplePayloadSchema = z
  .object({
    kind: z.literal("mishop.native-simple-preview"),
    version: z.literal(1),
    product: z.object({ id: positiveId, name: text }).strict(),
    projection: simpleProjection,
  })
  .strict();
export function freezeSimpleNativePreview(
  product: { id: number; name: string },
  projection: PodProjection,
) {
  const payload = simplePayloadSchema.parse({
    kind: "mishop.native-simple-preview",
    version: 1,
    product,
    projection,
  });
  if (projection.campaignId !== product.id || projection.podProductId !== product.id)
    throw Error("Invalid simple preview binding");
  return { ...payload, digest: createHash("sha256").update(stable(payload)).digest("hex") };
}
export function verifySimpleNativePreview(raw: unknown, productId: number): PodProjection | null {
  try {
    const row = record(raw),
      { digest, ...rest } = row,
      payload = simplePayloadSchema.parse(rest);
    if (
      payload.product.id !== productId ||
      payload.projection.campaignId !== productId ||
      payload.projection.podProductId !== productId ||
      digest !== createHash("sha256").update(stable(payload)).digest("hex")
    )
      return null;
    return payload.projection;
  } catch {
    return null;
  }
}
