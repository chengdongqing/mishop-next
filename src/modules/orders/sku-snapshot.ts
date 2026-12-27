import type { SkuAttribute } from "@/types/product";

/** Never consult today's catalog for an historical order. Null predates the snapshot migration. */
export function orderSkuAttributes(attributes?: SkuAttribute[] | null) {
  if (!Array.isArray(attributes)) return "";
  return attributes
    .filter((a) => a && typeof a.name === "string" && typeof a.value === "string")
    .map(({ name, value }) => name + ": " + value)
    .join(" · ");
}
