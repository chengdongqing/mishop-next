import { z } from "zod";
import { validateLocalizedContentTranslations } from "@/i18n/localized-content";
/** An omitted field retains stored translations; explicit null/{} clears them. */
export function localizedFieldsSchema<Field extends string>(
  fields: readonly Field[],
  lengths: Partial<Record<Field, number>>,
) {
  return z
    .unknown()
    .transform((input, context) => {
      const parsed = validateLocalizedContentTranslations(input, fields, lengths);
      if (!parsed.ok) {
        context.addIssue({ code: "custom", message: "请检查多语言内容" });
        return z.NEVER;
      }
      return parsed.value;
    })
    .optional();
}
export const productTranslationsSchema = localizedFieldsSchema(["name", "description"] as const, {
  name: 200,
  description: 8000,
});
export const skuTranslationsSchema = localizedFieldsSchema(["name"] as const, { name: 150 });
export const groupTranslationsSchema = localizedFieldsSchema(["name"] as const, { name: 120 });
export const dynamicTabTranslationsSchema = localizedFieldsSchema(["label"] as const, {
  label: 120,
});
