"use server";
import {
  admitEffectPreview,
  attachEffectPreview,
  effectPreviewRateLimited,
  effectPreviewUnavailable,
  effectPreviewUrls,
} from "@/modules/customization/effect-preview-repository";
import { readEffectPreviewForm } from "@/modules/customization/effect-preview-image";
import { requireUserId } from "@/modules/auth/session";

import { getDatabase } from "@/infrastructure/database";
import { Result } from "@/lib/result";
import { productSkus, products } from "@/lib/schema";
import { and, eq, inArray, isNull } from "drizzle-orm";
import {
  buyerCustomization,
  nativeCustomizationRequest,
  isNativeCustomization,
  validCustomization,
} from "@/modules/cart/customization";
import type { CustomizationRequest } from "@/types/customization";
import { requiresNativeCustomization } from "@/modules/customization/published-customization";
import { headers } from "next/headers";
import {
  nativeCheckoutConfig,
  nativeCheckoutRequestAllowed,
} from "@/modules/customization/checkout-mode";
import {
  resolveNativeCheckoutSnapshotDetailed,
  nativeCheckoutErrorMessages,
} from "@/modules/customization/customization-checkout";
import { cartCustomizationDisplayIssues } from "@/modules/cart/customization-display";
import { approveCartCustomization } from "@/modules/cart/checkout-policy";
import { nativeUnitPrice, nativeFeePerUnit } from "@/modules/customization/native-fee-snapshot";
import Decimal from "decimal.js";
import { quoteCartProducts } from "@/modules/flash-sale/cart-quote";
import { readCart, readCheckoutDetailed } from "@/modules/cart/read";
import {
  checkoutRowIssue,
  type CheckoutRead,
  type CheckoutIssue,
} from "@/modules/cart/checkout-feedback";
import { CartProduct } from "@/types/product";
import {
  CartError,
  skuDeletedIssue,
  cartInput,
  cartPatch,
  positiveId,
  cartPrice,
} from "@/modules/cart/rules";
import {
  writeCart,
  patchCart,
  checkCart,
  deleteCartItems,
  acceptCartReprice,
} from "@/modules/cart/write";
import { z } from "zod";
import { recordCartAddition } from "@/modules/analytics/behavior";
import { claimGuestOwner, readGuestOwner } from "@/modules/customization/guest-owner";

async function requireOrdinarySku(skuId: number, allowArchivedSync = false) {
  const sku = await getDatabase().query.productSkus.findFirst({
    columns: { productId: true, deletedAt: true },
    where: eq(productSkus.id, skuId),
  });
  if (!sku) throw new CartError("商品不存在");
  if (sku.deletedAt != null) {
    if (allowArchivedSync) return;
    throw new CartError(skuDeletedIssue);
  }
  let required: boolean;
  try {
    required = await requiresNativeCustomization(sku.productId, skuId);
  } catch {
    throw new CartError("定制绑定配置不可用，请联系管理员");
  }
  if (required) throw new CartError("该商品需要先完成个性化设计");
}
export async function addToCart(product: {
  productId?: number;
  skuId: number;
  attributeRevision?: number;
  flashItemId?: number | null;
  flashUnitPrice?: string | null;
  quantity?: number;
  checked?: boolean;
}) {
  const userId = await requireUserId();
  const parsed = cartInput.safeParse({
    ...product,
    quantity: product?.quantity === undefined ? 1 : product.quantity,
  });
  if (!parsed.success) return Result.fail("商品或数量无效");
  try {
    await requireOrdinarySku(parsed.data.skuId);
    await writeCart(getDatabase(), userId, [parsed.data], "add");
    await recordCartAddition(userId, parsed.data.skuId, parsed.data.quantity);
    return Result.ok();
  } catch (error) {
    if (error instanceof CartError) return Result.fail(error.message);
    throw error;
  }
}

/** Simple preview remains non-purchasable; only the native checkout path can write a customized cart line. */
export async function addCustomizedToCart(_request: CustomizationRequest & { quantity: number }) {
  await requireUserId();
  return Result.fail("个性化结算暂未开放");
}

/** Same-host authenticated native selection, explicitly enabled local or isolated checkout only. */
export async function addNativeCustomizedToCart(
  request: {
    productId: number;
    skuId: number;
    revision: string;
    attributeRevision?: number;
    selection: unknown;
    quantity: number;
    expectedUnitPrice?: string;
  },
  preview?: FormData,
) {
  const userId = await requireUserId();
  const config = nativeCheckoutConfig();
  if (
    !config ||
    (config.mode !== "isolated_fixture" && !nativeCheckoutRequestAllowed(config, await headers()))
  )
    return Result.fail("个性化结算暂未开放");
  const parsed = nativeCustomizationRequest.safeParse(request);
  if (!parsed.success) return Result.fail("个性化设计参数无效");
  let stage = "preflight";
  const diagnostic = (reason: string) =>
    console.warn(
      `Native customization add blocked productId=${parsed.data.productId} skuId=${parsed.data.skuId} stage=${stage} reason=${reason}`,
    );
  try {
    const { quantity, expectedUnitPrice, ...selection } = parsed.data;
    const resolved = await resolveNativeCheckoutSnapshotDetailed({ ...selection, userId });
    if (!resolved.ok) {
      // Operational reason only: no buyer data, answer values, files or credentials.
      console.warn(
        `Native customization checkout blocked productId=${selection.productId} skuId=${selection.skuId} reason=${resolved.reason} diagnostic=${resolved.diagnostic ?? "none"}`,
      );
      return Result.fail(nativeCheckoutErrorMessages[resolved.reason]);
    }
    stage = "snapshot";
    const trusted = resolved.line;
    if (
      !trusted ||
      !isNativeCustomization(trusted.snapshot) ||
      !validCustomization(trusted.lineKey, trusted.snapshot)
    ) {
      diagnostic("invalid_snapshot");
      return Result.fail("个性化设计无效，请重新设计");
    }
    stage = "quote";
    const fee = nativeFeePerUnit(trusted.snapshot);
    if (fee !== "0.00" || expectedUnitPrice !== undefined) {
      const host = await getDatabase().query.productSkus.findFirst({
        columns: { price: true },
        where: and(
          eq(productSkus.id, selection.skuId),
          isNull(productSkus.deletedAt),
          eq(productSkus.productId, selection.productId),
        ),
      });
      if (
        !host ||
        !expectedUnitPrice ||
        !new Decimal(nativeUnitPrice(host.price, trusted.snapshot)).eq(expectedUnitPrice)
      ) {
        diagnostic("quote_changed");
        return Result.fail("定制价格已变化，请重新确认报价");
      }
    }
    stage = "preview";
    if (!(await admitEffectPreview(userId))) return Result.fail(effectPreviewRateLimited);
    let image;
    try {
      image = await readEffectPreviewForm(preview);
    } catch {
      return Result.fail(effectPreviewUnavailable);
    }
    stage = "write_cart";
    await writeCart(
      getDatabase(),
      userId,
      [
        {
          skuId: selection.skuId,
          ...(selection.attributeRevision === undefined
            ? {}
            : { attributeRevision: selection.attributeRevision }),
          quantity,
          trustedCustomization: trusted,
          trustedProductId: selection.productId,
          trustedExpectedUnitPrice: expectedUnitPrice,
          trustedEffectPreview: image,
        },
      ],
      "add",
    );
    await recordCartAddition(userId, selection.skuId, quantity);
    return Result.ok();
  } catch (error) {
    // Drizzle may wrap SQL exceptions. Log only a small safe vocabulary;
    // do not emit SQL parameters, buyer answers, identities or private assets.
    const safeCartReasons: Record<string, string> = {
      "个性化设计已更新，请重新设计": "publication_changed",
      本地模拟定制订单不能用于正式交易: "local_test_not_allowed",
      该商品需要先完成个性化设计: "customization_required",
      商品库存不足: "stock",
      商品加入购物车数量超过限购数: "limit",
      "商品规格已变化，请删除后重新选择": "sku_revision",
      商品已下架: "disabled",
      "个性化配置已变化，请重新设计": "line_changed",
      "定制价格已变化，请重新确认报价": "quote_changed",
    };
    let reason =
      error instanceof CartError && Object.hasOwn(safeCartReasons, error.message)
        ? safeCartReasons[error.message]
        : "unknown";
    let detail: unknown = error;
    for (let i = 0; i < 3 && detail && typeof detail === "object"; i++) {
      const e = detail as { code?: unknown; cause?: unknown };
      if (
        typeof e.code === "string" &&
        [
          "ER_LOCK_DEADLOCK",
          "ER_LOCK_WAIT_TIMEOUT",
          "ER_NO_SUCH_TABLE",
          "ER_BAD_FIELD_ERROR",
          "ER_DATA_TOO_LONG",
          "ER_DUP_ENTRY",
          "ER_CHECK_CONSTRAINT_VIOLATED",
          "ER_NO_REFERENCED_ROW_2",
          "ER_OUT_OF_SORTMEMORY",
          "ER_NET_PACKET_TOO_LARGE",
          "ECONNRESET",
          "ETIMEDOUT",
        ].includes(e.code)
      ) {
        reason = e.code;
        break;
      }
      detail = e.cause;
    }
    diagnostic(reason);
    return Result.fail(
      error instanceof CartError
        ? error.message
        : error instanceof Error && error.message === effectPreviewRateLimited
          ? effectPreviewRateLimited
          : "个性化商品无法加入购物车，请重新设计",
    );
  }
}

export async function modifyCartItem(product: {
  id: number;
  quantity?: number;
  checked?: boolean;
}) {
  const userId = await requireUserId();
  const parsed = cartPatch.safeParse(product);
  if (!parsed.success) return Result.fail("购物车参数无效");
  return patchCart(getDatabase(), userId, parsed.data);
}

export async function modifyAllChecked(checked: boolean) {
  const userId = await requireUserId();
  await checkCart(getDatabase(), userId, z.boolean().parse(checked));
}

export async function findCartItems(): Promise<CartProduct[]> {
  const userId = await requireUserId();
  const db = getDatabase();
  const products = await readCart(db, userId);
  // Display checks and authorized preview URL metadata are independent.
  // Full native checkout/print approval belongs to checkout and order creation.
  const [urls, issues] = await Promise.all([
    effectPreviewUrls("cart", userId, products),
    cartCustomizationDisplayIssues(db, products),
  ]);
  return products.map((raw) => {
    const product = attachEffectPreview(raw, urls);
    const issue = issues.get(raw);
    return buyerCustomization(issue ? { ...product, customizationIssue: issue } : product);
  });
}

/** Public, bounded discount validation for local guest cart. No identity or stock is reserved. */
export async function refreshGuestCartQuotes(input: CartProduct[]) {
  const lines = z
    .array(
      cartInput.extend({
        price: z.string().regex(/^\d{1,8}(?:\.\d{1,2})?$/),
        ordinaryPrice: z
          .string()
          .regex(/^\d{1,8}(?:\.\d{1,2})?$/)
          .optional(),
      }),
    )
    .max(100)
    .parse(input);
  const database = getDatabase();
  const skuRows = lines.length
    ? await database
        .select({
          id: productSkus.id,
          price: productSkus.price,
          deletedAt: productSkus.deletedAt,
          enabled: products.enabled,
        })
        .from(productSkus)
        .innerJoin(products, eq(products.id, productSkus.productId))
        .where(
          and(
            inArray(
              productSkus.id,
              lines.map((line) => line.skuId),
            ),
          ),
        )
    : [];
  const currentPrices = new Map(
    skuRows.filter((sku) => sku.enabled && sku.deletedAt == null).map((sku) => [sku.id, sku.price]),
  );
  const deleted = new Set(skuRows.filter((sku) => sku.deletedAt != null).map((sku) => sku.id));
  const guestLines: CartProduct[] = lines.map((line) => ({
    ...line,
    ...(deleted.has(line.skuId)
      ? { skuDeleted: true as const, enabled: false, attributeIssue: skuDeletedIssue }
      : {}),
    price: currentPrices.get(line.skuId) ?? line.price,
    ordinaryPrice: currentPrices.get(line.skuId) ?? line.ordinaryPrice,
    productId: 0,
    productName: "",
    fullName: "",
    skuName: "",
    pictureUrl: "",
    checked: line.checked ?? true,
  }));
  const result = await quoteCartProducts(database, 0, guestLines);
  return result.map(
    ({
      skuId,
      flashItemId,
      flashUnitPrice,
      ordinaryPrice,
      price,
      flashIssue,
      flashTiming,
      flashReprice,
      skuDeleted,
      attributeIssue,
      enabled,
    }) => ({
      skuId,
      ...(skuDeleted ? { skuDeleted, attributeIssue } : {}),
      ...(enabled === false ? { enabled: false } : {}),
      flashItemId,
      flashUnitPrice,
      ordinaryPrice,
      price,
      flashIssue,
      flashTiming,
      flashReprice: currentPrices.has(skuId) ? flashReprice : undefined,
    }),
  );
}

export async function refreshGuestNativeCartQuotes(raw: unknown) {
  const rows = z
    .array(
      z.object({
        lineKey: z.string().regex(/^[a-f0-9]{64}$/),
        skuId: positiveId,
        productId: positiveId,
      }),
    )
    .max(30)
    .parse(raw);
  const { refreshGuestNativeCartRows } = await import("@/modules/cart/guest-native-cart");
  return refreshGuestNativeCartRows(await readGuestOwner(), rows);
}

export async function removeFromCart(id: number) {
  const userId = await requireUserId();
  await deleteCartItems(getDatabase(), userId, positiveId.parse(id));
}

export async function removeSelected() {
  const userId = await requireUserId();
  await deleteCartItems(getDatabase(), userId, "selected");
}

export async function syncCart(products: CartProduct[]) {
  const userId = await requireUserId();

  const ordinary = z.array(cartInput).max(100).parse(products);
  const customs = products.filter(
    (product) => product.lineKey || product.customization || product.guestCustomization,
  );
  if (
    customs.some(
      (product) => !product.guestCustomization || !product.lineKey || !product.customization,
    )
  )
    throw new CartError("访客购物车不能同步个性化商品");
  // Ordinary rows still cannot bypass native customization requirements.
  const items = ordinary.filter((_item, index) => !customs.includes(products[index]));
  for (const item of items) await requireOrdinarySku(item.skuId, true);
  const customSkuIds = [...new Set(customs.map((product) => product.skuId))];
  const archivedCustoms = customSkuIds.length
    ? await getDatabase()
        .select({ id: productSkus.id, deletedAt: productSkus.deletedAt })
        .from(productSkus)
        .where(inArray(productSkus.id, customSkuIds))
    : [];
  const deletedCustomIds = new Set(
    archivedCustoms.filter((row) => row.deletedAt != null).map((row) => row.id),
  );
  const retained = customs.filter((product) => deletedCustomIds.has(product.skuId));
  const retainedLineKeys = retained.map((product) => product.skuId + ":" + product.lineKey);
  const transferable = customs.filter((product) => !deletedCustomIds.has(product.skuId));
  const trusted: Parameters<typeof writeCart>[2] = [];
  if (transferable.length) {
    const config = nativeCheckoutConfig();
    if (!config || !nativeCheckoutRequestAllowed(config, await headers()))
      throw new CartError("个性化结算暂未开放");
    const owner = await readGuestOwner(true);
    if (!owner || !(await claimGuestOwner(owner, userId)))
      throw new CartError("访客定制已过期，请重新设计");
    const { guestNativeCartMutation } = await import("@/modules/cart/guest-native-cart");
    const identities = new Set<string>();
    for (const product of transferable) {
      const key = product.skuId + ":" + product.lineKey;
      if (identities.has(key)) throw new CartError("购物车商品重复");
      identities.add(key);
      trusted.push(await guestNativeCartMutation(owner, userId, product));
    }
  }
  if (items.length || trusted.length) {
    // Preserve the guest's oldest-first sequence across mixed ordinary and
    // customized rows. Validation stays separate; only insertion order changes.
    let customIndex = 0;
    const ordered = products.flatMap((product, index) =>
      retained.includes(product)
        ? []
        : transferable.includes(product)
          ? [trusted[customIndex++]!]
          : [ordinary[index]],
    );
    await writeCart(getDatabase(), userId, ordered, "sync");
  }
  return retainedLineKeys.length ? { retainedLineKeys } : undefined;
}

/**
 * 购物车结算
 */
export async function getCheckoutData(): Promise<CheckoutRead> {
  const userId = await requireUserId();
  try {
    const db = getDatabase();
    const checkout = await readCheckoutDetailed(db, userId);
    if (!checkout.ok) return checkout;
    const products = checkout.data.products;
    // Confirmation is a read, not approval for an order. Native publication
    // metadata and previews are cheap; full asset/print preflight is reserved
    // for the server-side createOrder action, which repeats catalog checks.
    const [displayIssues, urls] = await Promise.all([
      cartCustomizationDisplayIssues(db, products),
      effectPreviewUrls("cart", userId, products),
    ]);
    const issues: CheckoutIssue[] = [];
    for (const product of products) {
      const issue = displayIssues.get(product);
      if (issue) {
        issues.push(checkoutRowIssue(product, issue));
        continue;
      }
      if (product.lineKey) continue;
      // An ordinary cart row may require a native design. Check its
      // lightweight policy without running a print preflight.
      try {
        await approveCartCustomization([product], userId);
      } catch (error) {
        issues.push(
          checkoutRowIssue(
            product,
            error instanceof CartError ? error.message : "结算暂不可用，请稍后重试",
          ),
        );
      }
    }
    if (issues.length) return { ok: false, issues };
    return {
      ok: true,
      data: {
        ...checkout.data,
        products: checkout.data.products.map((line) =>
          buyerCustomization(attachEffectPreview(line, urls)),
        ),
      },
    };
  } catch {
    return { ok: false, issues: [{ reason: "结算暂不可用，请稍后重试" }] };
  }
}

export async function acceptCartPrice(raw: unknown) {
  const userId = await requireUserId();
  const parsed = z
    .object({
      id: positiveId,
      previousItemId: positiveId,
      previousPrice: cartPrice,
      nextItemId: positiveId.nullable(),
      nextPrice: cartPrice,
    })
    .safeParse(raw);
  if (!parsed.success) return Result.fail("购物车参数无效");
  try {
    await acceptCartReprice(getDatabase(), userId, parsed.data);
    return Result.ok();
  } catch (e) {
    if (e instanceof CartError) return Result.fail(e.message);
    throw e;
  }
}
