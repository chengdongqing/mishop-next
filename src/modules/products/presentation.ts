/** A resource identifier is a positive signed MySQL INT, distinct from the product/tab slug. */
export const MAX_DYNAMIC_PAGE_ID = 2147483647;
export function validDynamicPageId(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0 &&
    value <= MAX_DYNAMIC_PAGE_ID
  );
}
export function parseDynamicPageId(value: unknown): number | undefined {
  if (validDynamicPageId(value)) return value;
  if (typeof value !== "string" || !/^[1-9]\d{0,9}$/.test(value)) return undefined;
  const id = Number(value);
  return validDynamicPageId(id) && String(id) === value ? id : undefined;
}
export function dynamicTemplateId(template?: string | null): number | undefined {
  return template?.startsWith("dynamic:") ? parseDynamicPageId(template.slice(8)) : undefined;
}
export function dynamicTemplateKey(id: number) {
  if (!validDynamicPageId(id)) throw new RangeError("Invalid dynamic page ID");
  return "dynamic:" + id;
}
export function isRegisteredTemplate(mode?: string | null, template?: string | null) {
  return mode === "dynamic" && dynamicTemplateId(template) !== undefined;
}
