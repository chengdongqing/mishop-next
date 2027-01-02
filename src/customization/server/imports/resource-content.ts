import type { Row } from "../seed";

/** Compare resource definitions, not import provenance, identifiers, timestamps,
 * or category display preferences. Keep all option parameters and ordering. */
const recordMetadata = new Set([
  "id",
  "pid",
  "relation_id",
  "createtime",
  "updatetime",
  "createtime_text",
  "updatetime_text",
]);
const displayFields = new Set(["switch", "showThumbnails", "placeholder"]);
export function resourceContent(row: Row) {
  return Object.fromEntries(Object.entries(row).filter(([key]) => !recordMetadata.has(key)));
}
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, child]) => [key, canonical(child)]),
    );
  return value;
}
export function resourceSignature(row: Row, category = false) {
  const result = resourceContent(row);
  if (category) {
    delete result.type;
    delete result.children_type;
    if (result.json && typeof result.json === "object") {
      result.json = Object.fromEntries(
        Object.entries(result.json).filter(([key]) => !displayFields.has(key)),
      );
      if (!Object.keys(result.json).length) delete result.json;
    }
  }
  return JSON.stringify(canonical(result));
}
