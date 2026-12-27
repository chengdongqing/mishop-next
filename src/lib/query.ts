export type Query = Record<string, string | string[] | undefined>;
export function first(value: Query[string]) {
  return Array.isArray(value) ? value[0] : value;
}
export function positiveNumber(value: Query[string]) {
  const raw = first(value);
  if (!raw || !/^\d+$/.test(raw)) return;
  const n = Number(raw);
  return n > 0 && Number.isSafeInteger(n) ? n : undefined;
}
export function pageNumber(value: Query[string], size: number) {
  const page = positiveNumber(value) ?? 1;
  return Number.isSafeInteger((page - 1) * size) ? page : 1;
}

/** Change only the page parameter; all existing filters, encoded values and anchors survive. */
export function pageHref(href: string, page: number, explicitFirst = false) {
  const base = "https://pagination.invalid";
  const url = new URL(href, base);
  if (url.origin !== base) throw Error("Pagination requires a local URL");
  if (page === 1 && !explicitFirst) url.searchParams.delete("page");
  else url.searchParams.set("page", String(page));
  return url.pathname + url.search + url.hash;
}
