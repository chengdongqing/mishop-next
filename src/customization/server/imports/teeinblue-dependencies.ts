import { id, record, records, type RecordValue } from "./teeinblue-source.ts";

/** Vendor historic single-condition format was an exact equality predicate;
 * the newer format declares action, match_type and an array. Do not reinterpret
 * malformed modern conditions as legacy or infer from labels. */
export function sourceDependency(value: unknown): {
  rules: RecordValue[];
  action: unknown;
  matchType: unknown;
  loadOn: boolean;
  legacy: boolean;
} {
  const dep = record(value);
  const legacy =
    dep.dependencies === undefined &&
    dep.action === undefined &&
    !!id(dep.element) &&
    Object.hasOwn(dep, "value");
  return {
    rules: legacy ? [{ element: dep.element, value: dep.value }] : records(dep.dependencies),
    action: legacy ? "show" : dep.action,
    matchType: legacy ? "all" : dep.match_type,
    loadOn: dep.show_by_default === true,
    legacy,
  };
}
