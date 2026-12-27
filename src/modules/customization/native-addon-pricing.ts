import "server-only";
import Decimal from "decimal.js";
import { z } from "zod";
import type { ArtworkDetail } from "@pod/contracts/api/v1";
import { evaluateConditions, positiveId } from "@pod/utils/artwork/condition-engine";
import { missingRequiredConditionAnswer, orderConditionNodes } from "@pod/server/order-conditions";

/** Inputs MUST be reconstructed from the current published product/design revision and
 * merchant-approved host SKU links on the server. These are intentionally not a
 * browser DTO, and no checkout/payment integration is enabled by this module. */
export type ApprovedAddonBinding = {
  artworkId: number;
  templateId: number;
  layerId: number;
  optionId: number;
  productId: number;
  skuId: number;
};
export type NativePricingSource = {
  productId: number;
  skuId: number;
  revision: string;
  designs: readonly ArtworkDetail[];
  approvedAddons: readonly ApprovedAddonBinding[];
};
export type HostPricingSku = {
  productId: number;
  skuId: number;
  name: string;
  price: string;
  stock: number;
  limits: number | null;
  enabled: boolean;
  requiresCustomization: boolean;
};
export type ReadPricingSku = (productId: number, skuId: number) => Promise<HostPricingSku | null>;
type MoneyLine = {
  kind: "template" | "option" | "text";
  artworkId: number;
  templateId: number;
  layerId?: number;
  optionId?: number;
  label: string;
  perUnit: string;
  total: string;
};
type AddonLine = {
  artworkId: number;
  templateId: number;
  layerId: number;
  optionId: number;
  productId: number;
  skuId: number;
  name: string;
  unitPrice: string;
  quantity: number;
  total: string;
};
export type NativeAddonQuote = {
  version: 1;
  productId: number;
  skuId: number;
  revision: string;
  quantity: number;
  baseUnit: string;
  baseTotal: string;
  feePerUnit: string;
  feeTotal: string;
  addonTotal: string;
  total: string;
  fees: MoneyLine[];
  addons: AddonLine[];
};
const id = z.number().int().positive().safe();
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const selectionSchema = z
  .object({
    version: z.literal(1),
    campaignId: id,
    podProductId: id,
    podSkuId: id.optional(),
    designRevision: digest,
    designs: z
      .array(
        z
          .object({
            artworkId: id,
            templateId: id,
            answers: z
              .array(
                z
                  .object({
                    layerId: id,
                    layerType: z.string().max(40),
                    value: z.record(z.string(), z.unknown()).optional(),
                  })
                  .strict(),
              )
              .max(500),
          })
          .strict(),
      )
      .min(1)
      .max(30),
  })
  .strict();
const moneyPattern = /^\d{1,8}(?:\.\d{1,2})?$/;
const obj = (x: unknown): Record<string, unknown> =>
  x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
const rows = (x: unknown) => (Array.isArray(x) ? x.map(obj) : []);
function fail(message: string): never {
  throw new Error(message);
}
function money(x: unknown, optional = false): Decimal {
  if (optional && (x === undefined || x === null || x === "")) return new Decimal(0);
  if (typeof x !== "string" && typeof x !== "number") fail("Invalid configured price");
  const value = String(x);
  if (!moneyPattern.test(value)) fail("Invalid configured price");
  return new Decimal(value);
}
function amount(x: Decimal) {
  if (!x.isFinite() || x.isNegative() || x.gt("99999999.99"))
    fail("Quote exceeds fixed monetary bounds");
  return x.toFixed(2);
}
function label(x: unknown) {
  return typeof x === "string" ? x.slice(0, 200) : "";
}
function bindingKey(x: {
  artworkId: number;
  templateId: number;
  layerId: number;
  optionId: number;
}) {
  return [x.artworkId, x.templateId, x.layerId, x.optionId].join(":");
}
function isOn(x: unknown) {
  if (x === undefined || x === null || x === false || x === 0 || x === "0") return false;
  if (x === true || x === 1 || x === "1") return true;
  return fail("Invalid pricing flag");
}
function forbidClientPricing(value: unknown) {
  const stack = [value];
  let visits = 0;
  while (stack.length) {
    const v = stack.pop();
    if (++visits > 5000) fail("Answer too large");
    if (!v || typeof v !== "object") continue;
    for (const [key, item] of Object.entries(v)) {
      if (
        /^(?:price|sku_price|money|amount|total|fee|quantity|product_id|sku_id|productId|skuId)$/i.test(
          key,
        )
      )
        fail("Client price or SKU identity is not accepted");
      if (item && typeof item === "object") stack.push(item);
    }
  }
}
function assertSku(
  sku: HostPricingSku | null,
  productId: number,
  skuId: number,
  additional: boolean,
): HostPricingSku {
  if (
    !sku ||
    sku.productId !== productId ||
    sku.skuId !== skuId ||
    !sku.enabled ||
    !Number.isInteger(sku.stock) ||
    sku.stock < 0 ||
    !(sku.limits === null || (Number.isInteger(sku.limits) && sku.limits > 0)) ||
    (additional && sku.requiresCustomization)
  )
    fail("Host SKU unavailable or not purchasable");
  money(sku.price);
  return sku;
}

/** A read-only quote; performs condition evaluation against server-side design resources and rejects
 * unresolved options, stale revision, missing priced defaults, forged fees or ambiguous SKU links.
 * Caller must re-run against locked SKU rows in a future atomic checkout transaction. */
export async function quoteNativeAddonPricing(
  source: NativePricingSource,
  raw: unknown,
  quantity: number,
  readSku: ReadPricingSku,
): Promise<NativeAddonQuote> {
  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 100 ||
    !id.safeParse(source.productId).success ||
    !id.safeParse(source.skuId).success ||
    !digest.safeParse(source.revision).success ||
    source.designs.length < 1 ||
    source.designs.length > 30 ||
    source.approvedAddons.length > 5000
  )
    fail("Invalid quote scope");
  const selected = selectionSchema.parse(raw);
  if (
    selected.campaignId !== source.productId ||
    selected.podProductId !== source.productId ||
    selected.designRevision !== source.revision ||
    (selected.podSkuId !== undefined && selected.podSkuId !== source.skuId) ||
    selected.designs.length !== source.designs.length
  )
    fail("Stale or mismatched personalization scope");
  const allDesigns = new Map(source.designs.map((d) => [d.id, d]));
  if (allDesigns.size !== source.designs.length) fail("Duplicate published design");
  const bindings = new Map<string, ApprovedAddonBinding>();
  for (const row of source.approvedAddons) {
    if (
      ![row.artworkId, row.templateId, row.layerId, row.optionId, row.productId, row.skuId].every(
        (x) => id.safeParse(x).success,
      ) ||
      bindings.has(bindingKey(row))
    )
      fail("Invalid or ambiguous approved addon binding");
    bindings.set(bindingKey(row), row);
  }
  const main = assertSku(
    await readSku(source.productId, source.skuId),
    source.productId,
    source.skuId,
    false,
  );
  const base = money(main.price);
  const fees: MoneyLine[] = [],
    addons: AddonLine[] = [];
  const cached = new Map<string, HostPricingSku>();
  cached.set(source.productId + ":" + source.skuId, main);
  const counts = new Map<string, number>([[source.productId + ":" + source.skuId, quantity]]);
  const fee = (
    kind: MoneyLine["kind"],
    artworkId: number,
    templateId: number,
    per: Decimal,
    title: string,
    layerId?: number,
    optionId?: number,
  ) => {
    if (per.gt(0))
      fees.push({
        kind,
        artworkId,
        templateId,
        ...(layerId !== undefined ? { layerId } : {}),
        ...(optionId !== undefined ? { optionId } : {}),
        label: title,
        perUnit: amount(per),
        total: amount(per.mul(quantity)),
      });
  };
  const seenDesign = new Set<number>();
  for (const selection of selected.designs) {
    const art = allDesigns.get(selection.artworkId);
    if (!art || seenDesign.has(selection.artworkId)) fail("Unpublished or duplicate design");
    seenDesign.add(selection.artworkId);
    const templates = rows(art.document.templates).filter(
      (t) => positiveId(t.tid ?? t.id) === selection.templateId,
    );
    if (templates.length !== 1) fail("Invalid template selection");
    const template = templates[0],
      layers = rows(template.layers),
      resources = rows(art.resources);
    if (!layers.length || layers.length > 500 || resources.length > 1500)
      fail("Published design exceeds quote bounds");
    const ids = layers.map((l) => positiveId(l.layer_id ?? l.id));
    if (ids.some((x) => !x) || new Set(ids).size !== layers.length)
      fail("Ambiguous published layer IDs");
    const resourceIds = resources.map((r) => positiveId(r.id));
    if (resourceIds.some((x) => !x) || new Set(resourceIds).size !== resources.length)
      fail("Ambiguous resource IDs");
    fee(
      "template",
      art.id,
      selection.templateId,
      money(template.custom_price, true),
      label(template.name),
    );
    const notes = selection.answers.map((a) => ({
      layer_id: a.layerId,
      layer_type: a.layerType,
      write: a.value ?? {},
    }));
    for (const n of notes) forbidClientPricing(n.write);
    const byNote = new Map(notes.map((n) => [n.layer_id, n]));
    if (byNote.size !== notes.length) fail("Duplicate personalization answer");
    const byLayer = new Map(layers.map((l) => [positiveId(l.layer_id ?? l.id), l]));
    const nodes = orderConditionNodes(layers, notes, resources),
      conditions = evaluateConditions(nodes),
      byNode = new Map(nodes.map((n) => [n.id, n]));
    for (const n of notes) {
      const layer = byLayer.get(n.layer_id),
        node = byNode.get(n.layer_id);
      if (
        !layer ||
        layer.type !== n.layer_type ||
        !node?.hasForm ||
        !conditions.get(n.layer_id)?.form
      )
        fail("Hidden, unknown or inactive answer");
      if (!["text", "paragraph", "option", "product", "image", "color"].includes(n.layer_type))
        fail("Unsupported paid personalization type");
      if (node.validChoices && n.write.id !== undefined && node.choice === undefined)
        fail("Resource option not approved for this layer");
    }
    for (const layer of layers) {
      const layerId = positiveId(layer.layer_id ?? layer.id)!;
      const prop = obj(layer.property),
        node = byNode.get(layerId),
        note = byNote.get(layerId);
      // The toggle may remain visible while the personalization itself is disabled.
      if (!conditions.get(layerId)?.available || !node?.hasForm) continue;
      if (missingRequiredConditionAnswer(layer, node, note))
        fail("Required personalization missing");
      if (layer.type === "neon" && isOn(obj(prop.neon).priceOn))
        fail("Neon pricing is not supported in this native quote");
      if (layer.type === "option" && isOn(obj(prop.base_option).priceOn)) {
        const cfg = obj(prop.base_option),
          priced = rows(obj(cfg.price).value);
        const pricedIds = priced.map((r) => positiveId(r.id));
        if (pricedIds.some((x) => !x) || new Set(pricedIds).size !== priced.length)
          fail("Invalid or duplicate option prices");
        for (const p of priced) money(p.price);
        if (node.choice !== undefined && !note) fail("Priced default requires an explicit answer");
        if (node.choice !== undefined) {
          const match = priced.find((p) => positiveId(p.id) === node.choice);
          if (match)
            fee(
              "option",
              art.id,
              selection.templateId,
              money(match.price),
              label(layer.title),
              layerId,
              node.choice,
            );
        }
      }
      if (layer.type === "text" && isOn(obj(prop.individuation_text).priceOn)) {
        const cfg = obj(prop.individuation_text);
        const rate = money(cfg.characterPrice),
          free = Number(cfg.characterFreeLimit ?? 0);
        if (!Number.isInteger(free) || free < 0 || free > 2000)
          fail("Invalid character pricing limit");
        if (!note) fail("Priced text requires explicit answer");
        const rawText = obj(note.write.valueTextProperty).text ?? note.write.text;
        if (typeof rawText !== "string" || rawText.length > 2000) fail("Invalid priced text");
        const limit = Number(cfg.inputLimit || 2000);
        if (!Number.isFinite(limit) || rawText.length > Math.min(2000, limit))
          fail("Priced text exceeds configured limit");
        const count = rawText.split("").filter((c) => c.trim()).length;
        fee(
          "text",
          art.id,
          selection.templateId,
          rate.mul(Math.max(0, count - free)),
          label(layer.title),
          layerId,
        );
      }
      if (layer.type === "product") {
        if (node.choice === undefined) continue;
        if (!note) fail("Addon default requires an explicit answer");
        const approved = bindings.get(
          bindingKey({
            artworkId: art.id,
            templateId: selection.templateId,
            layerId,
            optionId: node.choice,
          }),
        );
        if (!approved || approved.productId === source.productId)
          fail("Addon has no approved host SKU binding");
        const key = approved.productId + ":" + approved.skuId;
        const sku =
          cached.get(key) ??
          assertSku(
            await readSku(approved.productId, approved.skuId),
            approved.productId,
            approved.skuId,
            true,
          );
        cached.set(key, sku);
        counts.set(key, (counts.get(key) ?? 0) + quantity);
        if (counts.get(key)! > 10000) fail("Addon quantity exceeds bounds");
        const unit = money(sku.price);
        addons.push({
          artworkId: art.id,
          templateId: selection.templateId,
          layerId,
          optionId: node.choice,
          productId: sku.productId,
          skuId: sku.skuId,
          name: label(sku.name),
          unitPrice: amount(unit),
          quantity,
          total: amount(unit.mul(quantity)),
        });
      }
    }
  }
  for (const [key, total] of counts) {
    const sku = cached.get(key)!;
    if (total > sku.stock || (sku.limits !== null && total > sku.limits))
      fail("Host SKU inventory or purchase limit exceeded");
  }
  const feePer = fees.reduce((sum, line) => sum.plus(line.perUnit), new Decimal(0));
  const addonTotal = addons.reduce((sum, line) => sum.plus(line.total), new Decimal(0));
  return {
    version: 1,
    productId: source.productId,
    skuId: source.skuId,
    revision: source.revision,
    quantity,
    baseUnit: amount(base),
    baseTotal: amount(base.mul(quantity)),
    feePerUnit: amount(feePer),
    feeTotal: amount(feePer.mul(quantity)),
    addonTotal: amount(addonTotal),
    total: amount(base.plus(feePer).mul(quantity).plus(addonTotal)),
    fees,
    addons,
  };
}
