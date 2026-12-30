import type { SkuAttribute } from "@/types/product";

/** Read attributes from the order snapshot only. Null means no attributes were recorded. */
export function orderSkuAttributes(attributes?: SkuAttribute[] | null) {
  if (!Array.isArray(attributes)) return "";
  return attributes
    .filter((a) => a && typeof a.name === "string" && typeof a.value === "string")
    .map(({ name, value }) => name + ": " + value)
    .join(" · ");
}
