import { createContext } from "react";
import type { NativeMockupComposition } from "@/modules/customization/native-mockup";

export const NativeRepositionMockupContext = createContext<{
  mockups: readonly NativeMockupComposition[];
  skuId: number;
  preferredId?: number;
} | null>(null);

export function selectRepositionMockup(
  mockups: readonly NativeMockupComposition[],
  artworkId: number,
  skuId: number,
  preferredId?: number,
) {
  const matching = mockups.filter(
    (m) =>
      (!m.skuIds.length || m.skuIds.includes(skuId)) &&
      m.layers.some((layer) => layer.type !== "image" && layer.artworkId === artworkId),
  );
  return matching.find((m) => m.id === preferredId) ?? matching[0];
}
