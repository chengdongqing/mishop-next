import "server-only";
import { runDomain } from "@pod/server/api/operations";
import {
  invalid,
  integer,
  object,
  enumValue,
  string,
  type InputRecord,
} from "@pod/server/api/validation";
import type { JsonObject, JsonValue, PageResult, ResourceSummary } from "@pod/contracts/api/v1";
import type { Row } from "@pod/server/seed";

export function row(value: unknown): Row {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Row;
  throw new Error("Invalid domain response");
}
export function rows(value: unknown): Row[] {
  return Array.isArray(value) ? value.map(row) : [];
}
export function json(value: unknown): JsonValue {
  return JSON.parse(JSON.stringify(value ?? null));
}
export function config(value: unknown): JsonObject {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (json(value) as JsonObject)
    : {};
}
export function configs(value: unknown): JsonObject[] {
  return Array.isArray(value) ? value.map(config) : [];
}
export const str = (value: unknown) => (typeof value === "string" ? value : "");
export const nullableStr = (value: unknown) => str(value) || null;
export const strings = (value: unknown) =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
export const numbers = (value: unknown) =>
  Array.isArray(value) ? value.map(Number).filter(Number.isSafeInteger) : [];
export const num = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);
export const flag = (value: unknown) => value === true || value === 1 || value === "1";
export function iso(value: unknown): string | null {
  const date =
    typeof value === "number"
      ? new Date(value * 1000)
      : typeof value === "string" && value
        ? new Date(value)
        : null;
  return date && Number.isFinite(date.getTime()) ? date.toISOString() : null;
}
export function summary(value: Row): ResourceSummary {
  return {
    id: num(value.id),
    name: str(value.name || value.title),
    createdAt: iso(value.createtime ?? value.createdAt),
    updatedAt: iso(value.updatetime ?? value.updatedAt),
  };
}

type ListQuery = { page: number; pageSize: number; domainInput: InputRecord };
/** Validate typed Server Action list input without stringifying numeric filters. */
type BusinessListOptions = {
  sorts: Readonly<Record<string, string>>;
  filters?: Readonly<Record<string, (value: unknown) => unknown>>;
};
export function businessListQuery(input: unknown, options: BusinessListOptions): ListQuery {
  const value = object(input, "filters");
  const allowed = new Set([
    "search",
    "page",
    "pageSize",
    "sort",
    "direction",
    ...Object.keys(options.filters ?? {}),
  ]);
  for (const name of Object.keys(value)) if (!allowed.has(name)) invalid(name, "不支持的查询参数");
  const page = value.page === undefined ? 1 : integer(value.page, "page", 1, 1_000_000);
  const pageSize = value.pageSize === undefined ? 50 : integer(value.pageSize, "pageSize", 1, 500);
  const sort =
    value.sort === undefined ? "id" : enumValue(value.sort, "sort", Object.keys(options.sorts));
  const direction =
    value.direction === undefined
      ? "desc"
      : enumValue(value.direction, "direction", ["asc", "desc"] as const);
  const domainInput: InputRecord = {
    page,
    limit: pageSize,
    orderBy: options.sorts[sort],
    orderType: direction,
  };
  if (value.search !== undefined) domainInput.name = string(value.search, "search", 200, true);
  for (const [key, convert] of Object.entries(options.filters ?? {}))
    if (value[key] !== undefined) {
      const converted = convert(value[key]);
      if (converted && typeof converted === "object") Object.assign(domainInput, converted);
    }
  return { page, pageSize, domainInput };
}
export async function listFromBusiness<T>(
  table: string,
  input: unknown,
  options: BusinessListOptions,
  convert: (value: Row) => T,
): Promise<PageResult<T>> {
  const { domainInput, page, pageSize } = businessListQuery(input, options);
  const result = row(await runDomain(table, "getList", domainInput, true));
  return { items: rows(result.rows).map(convert), total: num(result.total), page, pageSize };
}

export const normalSorts = {
  id: "id",
  name: "name",
  createdAt: "createtime",
  updatedAt: "updatetime",
};
