/**
 * A group's child-category chooser and a leaf's clipart chooser have
 * independent vendor display fields. A true grouped clipart category uses a
 * dropdown when children_display_type is null/absent (vendor hierarchy docs);
 * numeric zero is also an explicitly observed dropdown encoding.
 *
 * Do not apply this default to ordinary leaves, conflate display_type with
 * children_display_type, infer from names, or guess other numeric values.
 */
export function groupedCategoryDisplay(value: unknown, groupedParent = false): "1" | "2" | "3" {
  if (value === 0 || value === "dropdown") return "2";
  if (value === "radio") return "3";
  if (value == null && groupedParent) return "2";
  // Explicit image layout and undocumented values retain the existing fallback.
  return "1";
}
