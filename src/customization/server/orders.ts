import Decimal from "decimal.js";
import { domain, DomainError, rows } from "./domain.ts";
import type { Row, State } from "./seed";
import { musicCatalog, MusicCatalogError } from "./music-catalog.ts";
import {
  orderConditionNodes,
  hasConfiguredCondition,
  missingRequiredConditionAnswer,
} from "./order-conditions.ts";
import { evaluateConditions, positiveId } from "../utils/artwork/condition-engine.ts";

type CartNote = {
  layer_id: number;
  layer_type: string;
  write?: Record<string, unknown>;
};
type DesignDetail = {
  artworkId: number;
  artworkName: string;
  templateId?: number;
  templateName?: string;
  previewUrl: string;
  cartNote: CartNote[];
};
type Fee = {
  label: string;
  amount: string;
  artworkId?: number;
  layerId?: number;
};
function positiveMoney(value: unknown): Decimal {
  try {
    const money = new Decimal(String(value ?? 0));
    if (money.isFinite() && money.gte(0)) return money;
  } catch {}
  throw new DomainError("商品或定制价格配置不合法");
}
function charCharge(value: unknown, rate: unknown, free: unknown) {
  const count = String(value ?? "")
    .split("")
    .filter((c) => c.trim()).length;
  return positiveMoney(rate).mul(Math.max(0, count - (Number(free) || 0)));
}
function addFee(fees: Fee[], label: string, price: Decimal, artworkId?: number, layerId?: number) {
  if (price.gt(0)) fees.push({ label, amount: price.toFixed(2), artworkId, layerId });
}
function array<T = Row>(value: unknown): T[] {
  return Array.isArray(value) ? value : [];
}
export function createPersonalizedOrder(state: State, input: Row) {
  const idempotency =
    typeof input.requestId === "string" && /^[\w-]{8,80}$/.test(input.requestId)
      ? input.requestId
      : undefined;
  const orderRows = rows(state, "orders");
  if (idempotency) {
    const exists = orderRows.find((r) => r.requestId === idempotency);
    if (exists) {
      if (
        exists.campaignId !== Number(input.campaignId) ||
        exists.productId !== Number(input.productId)
      )
        throw new DomainError("提交标识已使用");
      return {
        id: exists.id,
        number: exists.name,
        status: exists.status,
        amount: exists.amount,
      };
    }
  }
  const campaign = domain(
    state,
    "custom_activity",
    "indexRead",
    { id: input.campaignId },
    false,
  ) as Row;
  const product = rows(state, "product").find(
    (r) => r.id === Number(input.productId) && r.status === "1",
  );
  const publishedProduct = array(campaign.products).find((r) => r.product_id === product?.id);
  if (!product || !publishedProduct) throw new DomainError("商品或活动已失效");
  const quantity = Number(input.quantity ?? 1);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100)
    throw new DomainError("商品数量必须为 1 到 100 的整数");
  const variants = array(product.skuPrice),
    sku = variants.find((v) => v.id === Number(input.skuId));
  if (product.is_sku && !sku) throw new DomainError("请选择有效商品规格");
  if (sku && (sku.status !== "1" || Number(sku.stock) < quantity))
    throw new DomainError("所选规格库存不足");
  if (!sku && Number(product.stock) < quantity) throw new DomainError("商品库存不足");
  const base = positiveMoney(sku?.price ?? product.price);
  const details = array<DesignDetail>(input.customization?.customizationDetails);
  if (!details.length || details.length > 30) throw new DomainError("缺少有效定制设计");
  const print = array(publishedProduct.print);
  const media = new Set(rows(state, "media").map((m) => "/api/customization/media/" + m.key));
  const fees: Fee[] = [];
  const usedArtworks = new Set<number>();
  for (const detail of details) {
    if (usedArtworks.has(Number(detail.artworkId))) throw new DomainError("定制设计重复");
    usedArtworks.add(Number(detail.artworkId));
    const area = print.find((t) => t.template_id === Number(detail.artworkId));
    const artwork = area?.template_config;
    if (!artwork) throw new DomainError("设计与已发布活动不匹配");
    if (typeof detail.previewUrl !== "string" || !media.has(detail.previewUrl))
      throw new DomainError("打印文件不存在");
    const templates = array(artwork.templates);
    const template =
      templates.find((t) => Number(t.tid) === Number(detail.templateId)) ||
      (templates.length === 1 && detail.templateId == null ? templates[0] : undefined);
    if (!template) throw new DomainError("选择的设计模板无效");
    addFee(
      fees,
      artwork.name + " · " + template.name,
      positiveMoney(template.custom_price),
      artwork.id,
    );
    const notes = array<CartNote>(detail.cartNote);
    const layers = array(template.layers);
    const seen = new Set<number>();
    // Evaluate against the published design and actual submitted driver
    // choices, not the browser's filtered list or a client-provided flag.
    const conditionNodes = orderConditionNodes(layers, notes, array(artwork.clipart_categories));
    const conditions = evaluateConditions(conditionNodes);
    const conditionNodesById = new Map(conditionNodes.map((node) => [node.id, node]));
    for (const note of notes) {
      const layer = layers.find((l) => l.layer_id === Number(note.layer_id));
      if (!layer || layer.type !== note.layer_type || seen.has(layer.layer_id))
        throw new DomainError("定制表单与设计配置不匹配");
      if (
        layer.visible === false ||
        (hasConfiguredCondition(layer) && !conditions.get(Number(layer.layer_id))?.form)
      )
        throw new DomainError("定制表单包含不满足条件的隐藏图层");
      seen.add(layer.layer_id);
      const write = note.write || {},
        property = layer.property || {};
      const node = conditionNodesById.get(Number(layer.layer_id));
      if (
        node?.validChoices &&
        write.id !== undefined &&
        (!positiveId(write.id) || node.choice === undefined)
      )
        throw new DomainError("定制选项已失效或不属于该图层");
      if (layer.type === "music") {
        try {
          const selection = musicCatalog.validateSelection(note.write);
          if (!selection && property.individuation_music?.requiredOn)
            throw new DomainError("请选择或录入歌曲信息");
          // Persist the validated metadata snapshot, not client-supplied
          // playback or cover URLs and not the selection signature.
          note.write = selection || {};
        } catch (error) {
          if (error instanceof MusicCatalogError) throw new DomainError(error.message);
          throw error;
        }
      }
      if (layer.type === "option" && property.base_option?.priceOn) {
        const choice = array(property.base_option.price?.value).find(
          (v) => v.id === Number(write.id),
        );
        if (choice)
          addFee(fees, layer.title, positiveMoney(choice.price), artwork.id, layer.layer_id);
      }
      if (layer.type === "text" && property.individuation_text?.priceOn) {
        const cfg = property.individuation_text;
        addFee(
          fees,
          layer.title,
          charCharge(
            (write.valueTextProperty as Record<string, unknown> | undefined)?.text ?? write.text,
            cfg.characterPrice,
            cfg.characterFreeLimit,
          ),
          artwork.id,
          layer.layer_id,
        );
      }
      if (layer.type === "neon" && property.neon?.priceOn) {
        const cfg = property.neon;
        let total = cfg.characterPriceOn
          ? charCharge(write.text, cfg.characterPrice, cfg.characterFreeLimit)
          : new Decimal(0);
        if (cfg.colorPriceOn) {
          const selected = array(cfg.colors).find(
            (c) =>
              c.name === write.color ||
              c.origin_name === write.color ||
              c.thumb_image_name === write.color,
          );
          const colorId = selected?.id ?? cfg.colorCategory;
          total = total.plus(positiveMoney(cfg.colorPriceMap?.[colorId]));
        }
        addFee(fees, layer.title, total, artwork.id, layer.layer_id);
      }
      if (layer.type === "product" && write.id) {
        const option = array(artwork.clipart_categories)
          .flatMap((c) => array(c.list))
          .find((r) => r.id === Number(write.id));
        const additional = rows(state, "product").find(
          (r) => r.id === option?.product_id && r.status === "1",
        );
        const additionalSku = array(additional?.skuPrice).find((v) => v.id === option?.sku_id);
        if (!additional || !additionalSku || additionalSku.status !== "1")
          throw new DomainError("附加商品或规格已失效");
        addFee(
          fees,
          additional.title,
          positiveMoney(additionalSku.price),
          artwork.id,
          layer.layer_id,
        );
      }
    }
    const notesByLayer = new Map(notes.map((note) => [Number(note.layer_id), note]));
    for (const layer of layers) {
      const id = Number(layer.layer_id);
      if (
        hasConfiguredCondition(layer) &&
        conditions.get(id)?.form &&
        missingRequiredConditionAnswer(layer, conditionNodesById.get(id), notesByLayer.get(id))
      )
        throw new DomainError("请填写满足条件的必填定制选项");
    }
    // Unconditional, visible top-level music fields cannot be omitted to
    // bypass required selection. Conditional/grouped fields remain governed
    // by the storefront's conditional rendering.
    if (
      layers.some(
        (layer) =>
          layer.type === "music" &&
          layer.visible !== false &&
          !Number(layer.pid || 0) &&
          layer.property?.individuation_music?.requiredOn &&
          (!hasConfiguredCondition(layer) || conditions.get(Number(layer.layer_id))?.form) &&
          layer.property?.base_color?.option !== 0 &&
          !seen.has(layer.layer_id),
      )
    )
      throw new DomainError("请选择或录入歌曲信息");
  }
  const customizationPerUnit = fees.reduce((sum, fee) => sum.plus(fee.amount), new Decimal(0));
  const amount = base.plus(customizationPerUnit).mul(quantity).toFixed(2);
  const id = state.nextId++;
  const order = {
    id,
    name: "POD-" + id,
    requestId: idempotency,
    campaignId: campaign.id,
    productId: product.id,
    productTitle: product.title,
    skuId: sku?.id,
    variant: array<string>(sku?.product_sku_text).join(" / "),
    quantity,
    basePrice: base.toFixed(2),
    fees,
    amount,
    customization: input.customization,
    status: "pending_review",
    createdAt: new Date().toISOString(),
  };
  orderRows.push(order);
  return { id, number: order.name, status: order.status, amount: order.amount };
}
