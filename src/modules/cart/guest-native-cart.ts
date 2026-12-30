import { resolveVariantMedia } from "@/modules/products/variant-media";
import "server-only";
import Decimal from "decimal.js";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { getDatabase } from "@/infrastructure/database";
import { getRedis } from "@/infrastructure/redis";
import { products, productSkus } from "@/lib/schema";
import { buyerUploadDescriptorSchema } from "@pod/contracts/api/native-buyer-upload";
import { nativeUnitPrice } from "@/modules/customization/native-fee-snapshot";
import {
  guestDraftTtl,
  reserveGuestBytes,
  type GuestOwner,
} from "@/modules/customization/guest-owner";
import {
  resolveNativeCheckoutSnapshotDetailed,
  nativeCheckoutErrorMessages,
} from "@/modules/customization/customization-checkout";
import { admitEffectPreview } from "@/modules/customization/effect-preview-repository";
import {
  hashEffectPreview,
  MAX_EFFECT_PREVIEW_BYTES,
  readEffectPreviewForm,
} from "@/modules/customization/effect-preview-image";
import { preflightLaunch } from "@/modules/product-launch/policy";
import {
  buyerCustomization,
  isNativeCustomization,
  nativeCustomizationRequest,
  validCustomization,
} from "./customization";
import {
  CartError,
  cartInput,
  quantityError,
  sameSkuAttributeRevision,
  skuAttributeChanged,
  skuDeletedIssue,
} from "./rules";
import type { CartProduct } from "@/types/product";

const keyPattern = /^[a-f0-9]{64}$/;
const draftKey = (owner: GuestOwner, lineKey: string) =>
  "mishop:guest-customization:draft:" + owner + ":" + lineKey;
const unavailable = "访客定制已过期，请重新设计";
type NativeRequest = z.infer<typeof nativeCustomizationRequest>;
const draftSchema = z.object({
  request: nativeCustomizationRequest,
  basePrice: z.string(),
  preview: z.object({
    encoded: z.string().max(Math.ceil(MAX_EFFECT_PREVIEW_BYTES / 3) * 4),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    width: z.number().int().positive().max(1024),
    height: z.number().int().positive().max(1024),
  }),
});

async function readDraft(owner: GuestOwner, lineKey: string) {
  if (!keyPattern.test(owner) || !keyPattern.test(lineKey)) throw new CartError(unavailable);
  const raw = await getRedis().get(draftKey(owner, lineKey));
  if (!raw) throw new CartError(unavailable);
  const parsed = draftSchema.parse(JSON.parse(raw));
  const { encoded, ...fields } = parsed.preview;
  const bytes = Buffer.from(encoded, "base64");
  if (
    !bytes.length ||
    bytes.length > MAX_EFFECT_PREVIEW_BYTES ||
    hashEffectPreview(bytes) !== fields.sha256
  )
    throw new CartError(unavailable);
  return { request: parsed.request, basePrice: parsed.basePrice, image: { ...fields, bytes } };
}

async function resolveTrusted(request: NativeRequest, guest: GuestOwner, userId?: number) {
  const { quantity: _quantity, expectedUnitPrice: _price, ...selection } = request;
  const resolved = await resolveNativeCheckoutSnapshotDetailed({ ...selection, guest, userId });
  if (!resolved.ok) throw new CartError(nativeCheckoutErrorMessages[resolved.reason]);
  const line = resolved.line;
  if (!isNativeCustomization(line.snapshot) || !validCustomization(line.lineKey, line.snapshot))
    throw new CartError("个性化设计无效，请重新设计");
  return line;
}

/** Server resolves all public catalog and selected design fields. The browser
 * stores only a display projection and its line key; server-side Redis contains
 * the bounded replay request and decoded preview, scoped to the HttpOnly guest. */
export async function prepareGuestNativeCart(
  request: NativeRequest,
  owner: GuestOwner,
  preview?: FormData,
): Promise<CartProduct> {
  if (!(await admitEffectPreview("guest:" + owner)))
    throw new CartError("个性化效果图请求过多，请稍后重试");
  const line = await resolveTrusted(request, owner);
  const db = getDatabase();
  await preflightLaunch(db, 0, [request.skuId], "cart");
  const [sku] = await db
    .select({
      skuId: productSkus.id,
      deletedAt: productSkus.deletedAt,
      skuName: productSkus.name,
      price: productSkus.price,
      pictureUrl: productSkus.pictureUrl,
      gallery: productSkus.gallery,
      attributes: productSkus.attributes,
      mediaOverride: productSkus.mediaOverride,
      variantMedia: products.variantMedia,
      productPicture: products.pictureUrl,
      stocks: productSkus.stocks,
      limits: productSkus.limits,
      attributeRevision: productSkus.attributeRevision,
      productId: products.id,
      productName: products.name,
      productSlug: products.slug,
    })
    .from(productSkus)
    .innerJoin(products, eq(products.id, productSkus.productId))
    .where(
      and(
        eq(productSkus.id, request.skuId),
        eq(products.id, request.productId),
        eq(products.enabled, true),
      ),
    )
    .limit(1);
  if (!sku) throw new CartError("商品已下架");
  if (sku.deletedAt != null) throw new CartError(skuDeletedIssue);
  if (!sameSkuAttributeRevision(request.attributeRevision, sku.attributeRevision))
    throw new CartError(skuAttributeChanged);
  const issue = quantityError(request.quantity, sku);
  if (issue) throw new CartError(issue);
  const price = nativeUnitPrice(sku.price, line.snapshot);
  if (
    (request.expectedUnitPrice !== undefined || !new Decimal(price).eq(sku.price)) &&
    (!request.expectedUnitPrice || !new Decimal(price).eq(request.expectedUnitPrice))
  )
    throw new CartError("定制价格已变化，请重新确认报价");
  let image;
  try {
    image = await readEffectPreviewForm(preview);
  } catch {
    throw new CartError("个性化效果图生成失败，请重新预览");
  }
  const { bytes, ...fields } = image;
  const raw = JSON.stringify({
    request: { ...request, expectedUnitPrice: price, attributeRevision: sku.attributeRevision },
    basePrice: sku.price,
    preview: { ...fields, encoded: bytes.toString("base64") },
  });
  if (!(await reserveGuestBytes(owner, "draft", Buffer.byteLength(raw))))
    throw new CartError("个性化效果图请求过多，请稍后重试");
  await getRedis().set(draftKey(owner, line.lineKey), raw, "EX", guestDraftTtl);
  const {
    deletedAt: _deletedAt,
    gallery: _gallery,
    attributes: _attributes,
    mediaOverride: _mediaOverride,
    variantMedia,
    productPicture,
    ...display
  } = sku;
  return buyerCustomization({
    ...display,
    pictureUrl: resolveVariantMedia(variantMedia, sku, productPicture).pictureUrl,
    price,
    baseUnitPrice: sku.price,
    fullName: sku.productName + " " + sku.skuName,
    quantity: request.quantity,
    checked: true,
    guestCustomization: true as const,
    lineKey: line.lineKey,
    customization: line.snapshot,
    customizationEffectPreviewUrl: "/api/customization/guest-effect-previews/" + line.lineKey,
  });
}

export async function readGuestEffectPreview(owner: GuestOwner, lineKey: string) {
  return (await readDraft(owner, lineKey)).image.bytes;
}

/** No client display values, snapshot, URLs or price enter the real cart.
 * Only quantities/check state and the key are accepted; the design and quoted
 * unit price are re-read and revalidated against the published catalog. */
export async function guestNativeCartMutation(
  owner: GuestOwner,
  userId: number,
  input: CartProduct,
) {
  if (!input.guestCustomization || !input.lineKey) throw new CartError(unavailable);
  const validated = cartInput.parse(input);
  const { request, image } = await readDraft(owner, input.lineKey);
  if (
    validated.skuId !== request.skuId ||
    input.productId !== request.productId ||
    !sameSkuAttributeRevision(validated.attributeRevision, request.attributeRevision)
  )
    throw new CartError(unavailable);
  const trusted = await resolveTrusted(request, owner, userId);
  if (trusted.lineKey !== input.lineKey) throw new CartError("个性化设计已更新，请重新设计");
  const rawUploads = trusted.snapshot.production?.uploads;
  const uploadIds = Array.isArray(rawUploads)
    ? rawUploads.map((x) => buyerUploadDescriptorSchema.parse(x).uploadId)
    : [];
  return {
    skuId: request.skuId,
    quantity: validated.quantity,
    checked: validated.checked,
    attributeRevision: request.attributeRevision,
    trustedCustomization: trusted,
    trustedProductId: request.productId,
    trustedExpectedUnitPrice: request.expectedUnitPrice,
    trustedEffectPreview: image,
    trustedGuestTransfer: [...new Set(uploadIds)],
  };
}

/** Fast display refresh checks expiry and current host SKU details. The real
 * merge repeats design/fee validation, publication locks and stock checks. */
export async function refreshGuestNativeCartRows(
  owner: GuestOwner | undefined,
  inputs: readonly { lineKey: string; skuId: number; productId: number }[],
) {
  return Promise.all(
    inputs.map(async (item) => {
      const identity = { skuId: item.skuId, lineKey: item.lineKey };
      try {
        if (!owner) throw new CartError(unavailable);
        const [sku] = await getDatabase()
          .select({
            price: productSkus.price,
            deletedAt: productSkus.deletedAt,
            stocks: productSkus.stocks,
            limits: productSkus.limits,
            attributeRevision: productSkus.attributeRevision,
            enabled: products.enabled,
          })
          .from(productSkus)
          .innerJoin(products, eq(products.id, productSkus.productId))
          .where(and(eq(productSkus.id, item.skuId), eq(products.id, item.productId)))
          .limit(1);
        if (sku?.deletedAt != null)
          return {
            ...identity,
            skuDeleted: true as const,
            enabled: false,
            customizationIssue: skuDeletedIssue,
          };
        if (!sku?.enabled) return { ...identity, enabled: false, customizationIssue: "商品已下架" };
        const draft = await readDraft(owner, item.lineKey);
        if (draft.request.skuId !== item.skuId || draft.request.productId !== item.productId)
          throw new CartError(unavailable);
        const { stocks, limits, enabled } = sku;
        return {
          ...identity,
          stocks,
          limits,
          enabled,
          customizationIssue: !sameSkuAttributeRevision(
            draft.request.attributeRevision,
            sku.attributeRevision,
          )
            ? skuAttributeChanged
            : !new Decimal(sku.price).eq(draft.basePrice)
              ? "定制价格已变化，请重新确认报价"
              : undefined,
        };
      } catch {
        return { ...identity, customizationIssue: unavailable };
      }
    }),
  );
}
