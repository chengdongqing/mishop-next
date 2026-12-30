import { id, record, records, type RecordValue } from "./teeinblue-source.ts";

/** Vendor single-condition format uses an exact equality predicate;
 * the array format declares action and match_type. Do not reinterpret
 * malformed array conditions as single conditions or infer from labels. */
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
