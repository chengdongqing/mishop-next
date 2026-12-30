import type { LocalizedContentTranslations } from "@/i18n/localized-content";
import type { RecommendedProduct } from "@/types/product";

export type RecommendationContext = {
  productIds?: number[];
  categoryId?: number;
  excludeProductIds?: number[];
  cartStyle?: boolean;
};
export type ProductSignal = { id: number; categoryId: number; rootId: number; labels: number[] };
export type Candidate = RecommendedProduct &
  ProductSignal & {
    sales: number;
    ageDays: number;
    originalPrice?: string | null;
    productTranslations?: LocalizedContentTranslations | null;
    skuTranslations?: LocalizedContentTranslations | null;
  };
export type Signals = { popular: Map<number, number>; pairs: Map<number, Map<number, number>> };
export const emptySignals = (): Signals => ({ popular: new Map(), pairs: new Map() });
export function normalizeIds(input: unknown, limit: number) {
  if (!Array.isArray(input)) return [];
  return [
    ...new Set(
      input
        .slice(0, limit)
        .filter(
          (id: unknown): id is number =>
            typeof id === "number" && Number.isSafeInteger(id) && id > 0 && id <= 2147483647,
        ),
    ),
  ].sort((a, b) => a - b);
}
export function normalizeContext(input: unknown) {
  const x = input && typeof input === "object" ? (input as RecommendationContext) : {};
  return {
    ids: normalizeIds(x.productIds, 8),
    exclude: normalizeIds(x.excludeProductIds, 100),
    categoryId: normalizeIds([x.categoryId], 1)[0],
    cartStyle: x.cartStyle === true,
  };
}
export function recommendationLimit(n: number) {
  return Number.isFinite(n) ? Math.min(20, Math.max(0, Math.floor(n))) : 10;
}
export type SignalRow = {
  kind: "popular" | "pair";
  anchor: number;
  candidate: number | null;
  buyers: number;
};
export function buildSignals(rows: SignalRow[]): Signals {
  const out = emptySignals();
  for (const row of rows) {
    const a = Number(row.anchor),
      b = Number(row.candidate),
      n = Number(row.buyers);
    if (!Number.isSafeInteger(a) || a <= 0 || !Number.isFinite(n) || n < 3) continue;
    if (row.kind === "popular") {
      out.popular.set(a, n);
      continue;
    }
    if (!Number.isSafeInteger(b) || b <= 0 || a === b) continue;
    if (!out.pairs.has(a)) out.pairs.set(a, new Map());
    if (!out.pairs.has(b)) out.pairs.set(b, new Map());
    out.pairs.get(a)!.set(b, n);
    out.pairs.get(b)!.set(a, n);
  }
  return out;
}
export function collaborativeNeighbors(context: number[], signals: Signals) {
  const rank = new Map<number, number>();
  for (const seed of context) {
    for (const [id, n] of signals.pairs.get(seed) ?? []) {
      const confidence =
        n /
        Math.sqrt(
          Math.max(n, signals.popular.get(seed) ?? n) * Math.max(n, signals.popular.get(id) ?? n),
        );
      rank.set(id, Math.max(rank.get(id) ?? 0, 12 * confidence + Math.min(4, Math.log1p(n))));
    }
  }
  return rank;
}
export function rankRecommendations(
  candidates: Candidate[],
  context: ProductSignal[],
  explicitCategory?: number,
  signals: Signals = emptySignals(),
  excluded: number[] = [],
  limit = 10,
) {
  const excludedSet = new Set([...excluded, ...context.map((p) => p.id)]);
  const categories = new Set(context.map((p) => p.categoryId));
  if (explicitCategory) categories.add(explicitCategory);
  const roots = new Set(context.map((p) => p.rootId));
  if (explicitCategory) roots.add(explicitCategory);
  const labels = new Set(context.flatMap((p) => p.labels));
  const collaboration = collaborativeNeighbors(
    context.map((p) => p.id),
    signals,
  );
  const scored = [...new Map(candidates.map((c) => [c.id, c])).values()]
    .filter((c) => !excludedSet.has(c.id) && c.stocks !== undefined && c.stocks > 0)
    .map((c) => {
      const overlap = c.labels.filter((l) => labels.has(l)).length;
      const content =
        (categories.has(c.categoryId) ? 4 : roots.has(c.rootId) ? 1.6 : 0) +
        Math.min(3, overlap * 1.1);
      const verified = signals.popular.get(c.id) ?? 0;
      const heat =
        Math.min(8, 2 * Math.log1p(verified)) + Math.min(3, Math.log1p(Math.max(0, c.sales)) * 0.4);
      const fresh =
        Number.isFinite(c.ageDays) && c.ageDays >= 0 && c.ageDays < 30 ? 1 - c.ageDays / 30 : 0;
      return { c, score: (collaboration.get(c.id) ?? 0) + content + heat + fresh };
    })
    .sort((a, b) => b.score - a.score || b.c.sales - a.c.sales || b.c.id - a.c.id);
  // Prefer a diverse set of product categories, then fill remaining slots
  // rather than hide relevant choices when the catalog only has one category.
  const maxPerCategory = context.length || explicitCategory ? 4 : 2;
  const chosen: Candidate[] = [],
    deferred: Candidate[] = [];
  const counts = new Map<number, number>();
  for (const { c } of scored) {
    const group = c.categoryId || c.rootId || c.id,
      n = counts.get(group) ?? 0;
    if (n >= maxPerCategory) {
      deferred.push(c);
      continue;
    }
    chosen.push(c);
    counts.set(group, n + 1);
    if (chosen.length >= limit) return chosen;
  }
  return [...chosen, ...deferred].slice(0, limit);
}
