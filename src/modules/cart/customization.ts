import { nativeFeePerUnit } from "@/modules/customization/native-fee-snapshot";
import { buyerUploadDescriptorSchema } from "@pod/contracts/api/native-buyer-upload";
import {
  hasNativeLocalTest,
  parseNativeLocalTest,
} from "@/modules/customization/native-local-test";
import type { CustomizationSnapshot } from "@/types/customization";
import { z } from "zod";

export const customizationSnapshot = z
  .object({
    version: z.literal(1),
    campaignId: z.number().int().positive(),
    podProductId: z.number().int().positive(),
    designRevision: z.string().min(1).max(256),
    selections: z.record(z.string().min(1).max(128), z.string().max(2000)),
    production: z.record(z.string(), z.json()).optional(),
    display: z
      .array(z.object({ label: z.string().min(1).max(200), value: z.string().max(2000) }))
      .max(100),
  })
  .strict()
  .refine((s) => Object.keys(s.selections).length <= 100 && JSON.stringify(s).length <= 1_000_000);
export const customizationRequest = z
  .object({
    productId: z.number().int().positive(),
    skuId: z.number().int().positive(),
    revision: z.string().min(1).max(256),
    selections: z.record(z.string().min(1).max(128), z.string().max(2000)),
    quantity: z.number().int().positive().max(2147483647),
  })
  .strict()
  .refine((s) => Object.keys(s.selections).length <= 100 && JSON.stringify(s).length <= 100_000);
/** Native browser sends only bounded JSON selection, never a snapshot/price.
 * The trusted resolver performs complete published-design validation. */
function boundedNativeSelection(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const queue: Array<{ value: unknown; depth: number }> = [{ value, depth: 0 }];
  let nodes = 0,
    characters = 0;
  const seen = new Set<object>();
  while (queue.length) {
    const item = queue.pop()!;
    if (++nodes > 10000 || item.depth > 24) return false;
    if (item.value === null || typeof item.value === "boolean") continue;
    if (typeof item.value === "number") {
      if (!Number.isFinite(item.value)) return false;
      continue;
    }
    if (typeof item.value === "string") {
      characters += item.value.length;
      if (characters > 100000) return false;
      continue;
    }
    if (typeof item.value !== "object" || seen.has(item.value)) return false;
    seen.add(item.value);
    for (const [key, x] of Object.entries(item.value)) {
      if (key === "__proto__" || key === "constructor" || key === "prototype") return false;
      characters += key.length;
      if (characters > 100000) return false;
      queue.push({ value: x, depth: item.depth + 1 });
    }
  }
  return true;
}
export const nativeCustomizationRequest = z
  .object({
    productId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    skuId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    revision: z.string().regex(/^[a-f0-9]{64}$/),
    attributeRevision: z.number().int().positive().max(4294967295).optional(),
    selection: z.unknown().refine(boundedNativeSelection),
    expectedUnitPrice: z
      .string()
      .regex(/^\d{1,8}(?:\.\d{1,2})?$/)
      .optional(),
    quantity: z.number().int().positive().max(2147483647),
  })
  .strict();

export function isNativeCustomization(snapshot: CustomizationSnapshot | null | undefined) {
  return snapshot?.production?.kind === "mishop.native-checkout";
}
export function validCustomization(
  lineKey: string | null | undefined,
  snapshot: CustomizationSnapshot | null | undefined,
) {
  const key = lineKey ?? "";
  return key === ""
    ? snapshot == null
    : /^[a-f0-9]{64}$/.test(key) && customizationSnapshot.safeParse(snapshot).success;
}
/** Canonical JSON independent of native MySQL JSON object key ordering. */
function canonicalizeSnapshotValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalizeSnapshotValue);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, item]) => [key, canonicalizeSnapshotValue(item)]),
    );
  return value;
}
export function snapshotIdentity(snapshot: CustomizationSnapshot | null | undefined) {
  return snapshot ? JSON.stringify(canonicalizeSnapshotValue(snapshot)) : "";
}

/** Browser needs label/value and line identity, never full print projection. */
export function buyerCustomization<T extends { customization?: CustomizationSnapshot | null }>(
  line: T,
): T & { customizationPhotoIds?: string[] } {
  if (!line.customization) return line;
  const { production, ...customization } = line.customization;
  const native = production?.kind === "mishop.native-checkout";
  const testOnly = hasNativeLocalTest(line.customization);
  const marker = parseNativeLocalTest(production?.localTest);
  // Only frozen, validated native upload descriptors matching the exact
  // recorded selection may become private preview references.
  const photoIds = new Set<string>();
  if (native && Array.isArray(production?.uploads)) {
    for (const raw of production.uploads.slice(0, 10)) {
      const parsed = buyerUploadDescriptorSchema.safeParse(raw);
      if (!parsed.success) continue;
      const photo = parsed.data;
      if (
        photo.productId !== production.hostProductId ||
        photo.skuId !== production.hostSkuId ||
        photo.designRevision !== customization.designRevision
      )
        continue;
      try {
        const selected = JSON.parse(
          customization.selections[`${photo.artworkId}:${photo.templateId}:${photo.layerId}`],
        );
        if (selected?.uploadId === photo.uploadId) photoIds.add(photo.uploadId);
      } catch {
        // Invalid selection references remain text-only.
      }
    }
  }
  let fee: string | undefined;
  try {
    const amount = nativeFeePerUnit(line.customization);
    if (amount !== "0.00") fee = amount;
  } catch {
    /* corrupted pricing remains blocked by checkout */
  }
  return {
    ...line,
    customization: native ? { ...customization, selections: {} } : customization,
    ...(photoIds.size ? { customizationPhotoIds: [...photoIds] } : {}),
    ...(fee ? { customizationFee: fee } : {}),
    ...(testOnly
      ? {
          printTestOnly: true,
          ...(marker?.printStatus === "blocked" ? { printTestReason: marker.reason } : {}),
        }
      : {}),
  };
}
