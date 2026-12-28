import { createHash } from "node:crypto";
import { snapshotIdentity, validCustomization } from "@/modules/cart/customization";
import type { CustomizationSnapshot } from "@/types/customization";
import { hasNativeLocalTest, parseNativeLocalTest } from "./native-local-test";
import { parseNativeOrderPublication } from "./product-presentation-digest";

export function isManualNativeOrderLine(
  lineKey: string | null | undefined,
  snapshot: CustomizationSnapshot | null | undefined,
  productId: number,
  skuId: number,
) {
  const production = snapshot?.production;
  return (
    production?.kind === "mishop.native-checkout" &&
    production.fulfillment === "manual" &&
    production.hostProductId === productId &&
    production.hostSkuId === skuId &&
    !!parseNativeOrderPublication(production.publication) &&
    !hasNativeLocalTest(snapshot) &&
    validCustomization(lineKey, snapshot) &&
    createHash("sha256").update(snapshotIdentity(snapshot)).digest("hex") === lineKey
  );
}

/** Independently identify local test snapshots. Never grant production fulfillment. */
export function isLocalTestNativeOrderLine(
  lineKey: string | null | undefined,
  snapshot: CustomizationSnapshot | null | undefined,
  productId: number,
  skuId: number,
) {
  const p = snapshot?.production;
  return (
    p?.kind === "mishop.native-checkout" &&
    p.fulfillment !== "manual" &&
    p.hostProductId === productId &&
    p.hostSkuId === skuId &&
    !!parseNativeOrderPublication(p.publication) &&
    !!parseNativeLocalTest(p.localTest) &&
    validCustomization(lineKey, snapshot) &&
    createHash("sha256").update(snapshotIdentity(snapshot)).digest("hex") === lineKey
  );
}
