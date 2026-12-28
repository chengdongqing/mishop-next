import { z } from "zod";
import type { CustomizationSnapshot } from "@/types/customization";
/** This immutable marker is intentionally non-production and never supplied by a buyer. */
export const localPrintBlockReasons = [
  "source_resolution",
  "nested_groups",
  "layer_geometry",
  "image_transform",
  "image_aspect",
  "clipart_dimensions",
  "text_effects",
  "text_glyph_profile",
  "text_blank",
  "font_glyph",
] as const;
export const nativeLocalTestSchema = z.discriminatedUnion("printStatus", [
  z.object({ v: z.literal(1), printStatus: z.literal("verified") }).strict(),
  z
    .object({
      v: z.literal(1),
      printStatus: z.literal("blocked"),
      reason: z.enum(localPrintBlockReasons),
    })
    .strict(),
]);
export type NativeLocalTest = z.infer<typeof nativeLocalTestSchema>;
export function parseNativeLocalTest(value: unknown) {
  const parsed = nativeLocalTestSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
/** Unknown/malformed markers also fail closed for fulfillment and production. */
export function hasNativeLocalTest(snapshot: CustomizationSnapshot | null | undefined) {
  return !!snapshot?.production && Object.hasOwn(snapshot.production, "localTest");
}

/** Local-only explicit manual export can continue when the sole known issue is optical resolution. */
export function localTestPrintEligible(value: unknown) {
  const test = parseNativeLocalTest(value);
  return (
    test?.printStatus === "verified" ||
    (test?.printStatus === "blocked" && test.reason === "source_resolution")
  );
}
