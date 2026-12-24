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
