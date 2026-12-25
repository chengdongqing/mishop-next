import "server-only";
import { runDomain } from "@pod/server/api/operations";
import {
  invalid,
  numericString,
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

interface ListOptions {
  sorts: Readonly<Record<string, string>>;
  filters?: Readonly<Record<string, (v: string) => unknown>>;
}
type ListQuery = { page: number; pageSize: number; domainInput: InputRecord };
export function listQuery(query: URLSearchParams, options: ListOptions): ListQuery {
  const filterNames = Object.keys(options.filters || {});
  const allowed = new Set(["search", "page", "pageSize", "sort", "direction", ...filterNames]);
  for (const name of query.keys()) {
    if (!allowed.has(name)) invalid(name, "不支持的查询参数");
    if (query.getAll(name).length !== 1) invalid(name, "查询参数不可重复");
  }
  const page = query.has("page") ? numericString(query.get("page")!, "page", 1, 1_000_000) : 1;
  const pageSize = query.has("pageSize")
    ? numericString(query.get("pageSize")!, "pageSize", 1, 500)
    : 50;
  const sort = query.has("sort")
    ? enumValue(query.get("sort"), "sort", Object.keys(options.sorts))
    : "id";
  const direction = query.has("direction")
    ? enumValue(query.get("direction"), "direction", ["asc", "desc"] as const)
    : "desc";
  const domainInput: InputRecord = {
    page,
    limit: pageSize,
    orderBy: options.sorts[sort],
    orderType: direction,
  };
  if (query.has("search")) domainInput.name = string(query.get("search"), "search", 200, true);
  for (const name of filterNames)
    if (query.has(name)) {
      const converted = options.filters![name](query.get(name)!);
      if (converted && typeof converted === "object") Object.assign(domainInput, converted);
    }
  return { page, pageSize, domainInput };
}

export async function listFromDomain<T>(
  table: string,
  query: URLSearchParams,
  options: ListOptions,
  convert: (value: Row) => T,
): Promise<PageResult<T>> {
  const { domainInput, page, pageSize } = listQuery(query, options);
  const result = row(await runDomain(table, "getList", domainInput, true));
  return {
    items: rows(result.rows).map(convert),
    total: num(result.total),
    page,
    pageSize,
  };
}
export const normalSorts = {
  id: "id",
  name: "name",
  createdAt: "createtime",
  updatedAt: "updatetime",
};
