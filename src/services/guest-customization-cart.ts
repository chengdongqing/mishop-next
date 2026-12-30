"use server";
import { currentUserId } from "@/modules/auth/session";
import { Result } from "@/lib/result";
import { nativeCustomizationRequest } from "@/modules/cart/customization";
import { CartError } from "@/modules/cart/rules";
import {
  nativeCheckoutConfig,
  nativeCheckoutRequestAllowed,
} from "@/modules/customization/checkout-mode";
import { guestOwnerForMutation } from "@/modules/customization/guest-owner";
import { prepareGuestNativeCart } from "@/modules/cart/guest-native-cart";
import { headers } from "next/headers";

export async function addGuestNativeCustomizedToCart(raw: unknown, preview?: FormData) {
  const config = nativeCheckoutConfig();
  if (!config || !nativeCheckoutRequestAllowed(config, await headers()))
    return Result.fail("个性化结算暂未开放");
  if (await currentUserId()) return Result.fail("购物车身份尚未确认，请稍候");
  const parsed = nativeCustomizationRequest.safeParse(raw);
  if (!parsed.success) return Result.fail("个性化设计参数无效");
  try {
    const owner = await guestOwnerForMutation(config.mode === "manual");
    return Result.ok(await prepareGuestNativeCart(parsed.data, owner, preview));
  } catch (e) {
    return Result.fail(e instanceof CartError ? e.message : "个性化商品无法加入购物车，请重新设计");
  }
}
