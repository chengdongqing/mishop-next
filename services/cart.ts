"use server";
import { requireUserId } from "@/modules/auth/session";

import { getDatabase } from "@/infrastructure/database";
import { Result } from "@/lib/result";
import { productSkus } from "@/lib/schema";
import { eq } from "drizzle-orm";
import {
  buyerCustomization,
  nativeCustomizationRequest,
  isNativeCustomization,
  validCustomization,
} from "@/modules/cart/customization";
import type { CustomizationRequest } from "@/types/customization";
import { requiresNativeCustomization } from "@/modules/customization/public-product";
import { nativeCheckoutTestConfig } from "@/modules/customization/checkout-readiness";
import {
  resolveNativeCheckoutSnapshot,
  revalidateNativeCheckoutSnapshot,
} from "@/modules/customization/native-checkout-selection";
import { approveCartCustomization } from "@/modules/cart/checkout-policy";
import { readCart, readCheckout } from "@/modules/cart/read";
import { CartCheckout } from "@/types/cart";
import { CartProduct } from "@/types/product";
import { CartError, cartInput, cartPatch, positiveId } from "@/modules/cart/rules";
import { writeCart, patchCart, checkCart, deleteCartItems } from "@/modules/cart/write";
import { redirect } from "next/navigation";
import { z } from "zod";
import { recordCartAddition } from "@/modules/analytics/behavior";

async function requireOrdinarySku(skuId: number) {
  const sku = await getDatabase().query.productSkus.findFirst({
    columns: { productId: true },
    where: eq(productSkus.id, skuId),
  });
  if (!sku) throw new CartError("商品不存在");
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

/** Same-host native selection, synthetic checkout gate only. */
export async function addNativeCustomizedToCart(request: {
  productId: number;
  skuId: number;
  revision: string;
  attributeRevision?: number;
  selection: unknown;
  quantity: number;
}) {
  const userId = await requireUserId();
  if (!nativeCheckoutTestConfig()) return Result.fail("个性化结算暂未开放");
  const parsed = nativeCustomizationRequest.safeParse(request);
  if (!parsed.success) return Result.fail("个性化设计参数无效");
  try {
    const { quantity, ...selection } = parsed.data;
    const trusted = await resolveNativeCheckoutSnapshot(selection);
    if (
      !trusted ||
      !isNativeCustomization(trusted.snapshot) ||
      !validCustomization(trusted.lineKey, trusted.snapshot)
    )
      return Result.fail("个性化设计无效，请重新设计");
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
        },
      ],
      "add",
    );
    await recordCartAddition(userId, selection.skuId, quantity);
    return Result.ok();
  } catch (error) {
    return Result.fail(
      error instanceof CartError ? error.message : "个性化商品无法加入购物车，请重新设计",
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
  const products = await readCart(getDatabase(), userId);
  // Preserve the complete trusted snapshot until approval/issue evaluation,
  // then strip the production projection from all browser-bound cart rows.
  return Promise.all(
    products.map(async (product) => {
      if (!product.lineKey) return buyerCustomization(product);
      if (
        !product.customization ||
        !isNativeCustomization(product.customization) ||
        !nativeCheckoutTestConfig()
      )
        return buyerCustomization({
          ...product,
          customizationIssue: "个性化结算暂未开放，请取消选择或删除",
        });
      const valid =
        validCustomization(product.lineKey, product.customization) &&
        (await revalidateNativeCheckoutSnapshot({
          productId: product.productId,
          skuId: product.skuId,
          lineKey: product.lineKey,
          snapshot: product.customization,
        }));
      return buyerCustomization(
        valid ? product : { ...product, customizationIssue: "个性化设计已更新，请重新设计" },
      );
    }),
  );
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

  if (products.some((product) => product.lineKey || product.customization))
    throw new CartError("访客购物车不能同步个性化商品");
  const items = z.array(cartInput).parse(products);
  for (const item of items) await requireOrdinarySku(item.skuId);
  if (items.length) await writeCart(getDatabase(), userId, items, "sync");
}

/**
 * 购物车结算
 */
export async function getCheckoutData(): Promise<CartCheckout> {
  const userId = await requireUserId();

  const checkout = await readCheckout(getDatabase(), userId);
  if (!checkout) redirect("/cart?checkout=changed");
  try {
    await approveCartCustomization(checkout.products);
  } catch {
    redirect("/cart?checkout=changed");
  }
  return { ...checkout, products: checkout.products.map(buyerCustomization) };
}
