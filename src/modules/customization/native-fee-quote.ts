import "server-only";
import Decimal from "decimal.js";
import type { RuntimeSelection } from "@pod/contracts/api/pod-runtime";
import type { RichNativePreviewSnapshot } from "./native-preview-rich";
import { quoteNativeAddonPricing } from "./native-addon-pricing";
import { readNativeAddonHostSku } from "./native-addon-catalog";
import { nativeFeeSnapshotSchema } from "./native-fee-snapshot";
export async function quoteNativeFee(
  artifact: RichNativePreviewSnapshot,
  skuId: number,
  selection: RuntimeSelection,
  quantity: number,
) {
  hasNativeFeeRules(artifact);
  const quote = await quoteNativeAddonPricing(
    {
      productId: artifact.product.id,
      skuId,
      revision: artifact.digest,
      designs: artifact.designs,
      approvedAddons: [],
    },
    selection,
    quantity,
    readNativeAddonHostSku,
  );
  if (quote.addons.length || !new Decimal(quote.addonTotal).isZero())
    throw Error("Additional product purchase not supported");
  return { ...quote, unitPrice: new Decimal(quote.baseUnit).plus(quote.feePerUnit).toFixed(2) };
}
const object = (x: unknown): Record<string, unknown> =>
  x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
/** Avoid catalog/quote work for older genuinely unpriced configurations. */
export function hasNativeFeeRules(artifact: RichNativePreviewSnapshot) {
  let any = false;
  const enabled = (value: unknown) => {
    if ([undefined, null, false, 0, "0"].includes(value as never)) return false;
    if ([true, 1, "1"].includes(value as never)) return true;
    throw Error("Invalid configured fee flag");
  };
  for (const art of artifact.designs)
    for (const raw of art.document.templates) {
      const t = object(raw);
      if (
        t.custom_price !== undefined &&
        t.custom_price !== null &&
        t.custom_price !== "" &&
        Number(t.custom_price) !== 0
      )
        any = true;
      for (const rawLayer of Array.isArray(t.layers) ? t.layers : []) {
        const layer = object(rawLayer),
          p = object(layer.property);
        if (enabled(object(p.individuation_paragraph).priceOn) || enabled(object(p.neon).priceOn))
          throw Error("Unsupported authored fee type");
        if (enabled(object(p.individuation_text).priceOn)) {
          if (layer.type !== "text") throw Error("Mismatched text fee type");
          any = true;
        }
        if (enabled(object(p.base_option).priceOn)) {
          if (layer.type !== "option") throw Error("Mismatched option fee type");
          any = true;
        }
      }
    }
  return any;
}
export async function resolveNativeFeeSnapshot(
  artifact: RichNativePreviewSnapshot,
  skuId: number,
  selection: RuntimeSelection,
) {
  if (!hasNativeFeeRules(artifact)) return undefined;
  const quote = await quoteNativeFee(artifact, skuId, selection, 1);
  if (quote.feePerUnit === "0.00") return undefined;
  return nativeFeeSnapshotSchema.parse({
    v: 1,
    currency: "CNY",
    feePerUnit: quote.feePerUnit,
    fees: quote.fees,
  });
}
