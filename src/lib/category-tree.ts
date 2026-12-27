export type CategoryLink = { id: number; parentId: number };
export type CategoryRow = CategoryLink & { name: string };
export type CategoryOption = { value: number; label: string; children?: CategoryOption[] };

/** Existing catalog order is retained; missing or invalid parents become roots. */
export function categoryOptions(rows: readonly CategoryRow[]): CategoryOption[] {
  const unique = new Map<number, CategoryRow>();
  for (const row of rows)
    if (Number.isSafeInteger(row.id) && row.id > 0 && !unique.has(row.id)) unique.set(row.id, row);
  const nodes = new Map<number, CategoryOption>();
  for (const row of unique.values()) nodes.set(row.id, { value: row.id, label: row.name });
  const roots: CategoryOption[] = [];
  const cycles = new Map<number, boolean>();
  for (const row of unique.values()) {
    const node = nodes.get(row.id)!;
    // Guard self-links and historical/imported cycles; never create a recursive
    // options graph or silently lose an otherwise valid category.
    const seen = new Set<number>();
    let cursor = row.id;
    while (unique.has(cursor) && !cycles.has(cursor) && !seen.has(cursor)) {
      seen.add(cursor);
      cursor = unique.get(cursor)!.parentId;
    }
    const cyclic = seen.has(cursor) || cycles.get(cursor) === true;
    for (const id of seen) cycles.set(id, cyclic);
    const parent = cyclic ? undefined : nodes.get(row.parentId);
    if (parent) (parent.children ??= []).push(node);
    else roots.push(node);
  }
  return roots;
}

export function categoryPath(options: readonly CategoryOption[], id?: number): number[] {
  if (!id) return [];
  const paths = options.map((node) => ({ node, path: [node.value] }));
  const visited = new Set<number>();
  while (paths.length) {
    const { node, path } = paths.pop()!;
    if (visited.has(node.value)) continue;
    visited.add(node.value);
    if (node.value === id) return path;
    for (const child of node.children ?? [])
      paths.push({ node: child, path: [...path, child.value] });
  }
  return [];
}

/** Full descendant closure, including the selected real ID itself. */
export function categoryDescendantIds(rows: readonly CategoryLink[], root: number): number[] {
  const children = new Map<number, number[]>();
  for (const row of rows) {
    if (!Number.isSafeInteger(row.id) || row.id <= 0) continue;
    const values = children.get(row.parentId) ?? [];
    values.push(row.id);
    children.set(row.parentId, values);
  }
  const seen = new Set<number>();
  const queue = [root];
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    if (seen.has(id)) continue;
    seen.add(id);
    for (const child of children.get(id) ?? []) queue.push(child);
  }
  return [...seen];
}
