import { z } from "zod";
import {
  normalizeLocalizedContentTranslations,
  validateLocalizedContentTranslations,
  type LocalizedContentTranslations,
} from "@/i18n/localized-content";
export type ContentTranslations = LocalizedContentTranslations;
/** Undefined means the caller did not edit translations; explicit empty object clears them. */
export function translationSchema<F extends string>(
  fields: readonly F[],
  max: Partial<Record<F, number>>,
) {
  return z
    .unknown()
    .optional()
    .transform((raw, ctx) => {
      if (raw === undefined) return undefined;
      const result = validateLocalizedContentTranslations(raw, fields, max);
      if (!result.ok) {
        ctx.addIssue({ code: "custom", message: "invalid translations" });
        return z.NEVER;
      }
      // Keep the default column canonical even if an older payload carries zh-CN.
      Reflect.deleteProperty(result.value, "zh-CN");
      return result.value;
    });
}
export function canonicalTranslations(raw: unknown): ContentTranslations | undefined {
  const normalized = normalizeLocalizedContentTranslations(raw);
  Reflect.deleteProperty(normalized, "zh-CN");
  return Object.keys(normalized).length ? normalized : undefined;
}
export function equalTranslations(a: unknown, b: unknown) {
  return (
    JSON.stringify(canonicalTranslations(a) ?? {}) ===
    JSON.stringify(canonicalTranslations(b) ?? {})
  );
}
