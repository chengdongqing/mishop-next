import { ApiError } from "./request-policy";
import type { JsonObject } from "@pod/contracts/api/v1";

export type InputRecord = Record<string, unknown>;

export function invalid(field: string, message: string): never {
  throw new ApiError("BAD_REQUEST", "请求参数无效", 400, [{ field, message }]);
}

export function object(value: unknown, field = "body"): InputRecord {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return invalid(field, "必须为对象");
  return value as InputRecord;
}

export function keys(value: InputRecord, allowed: readonly string[], field = "body") {
  for (const key of Object.keys(value))
    if (!allowed.includes(key)) invalid(field + "." + key, "不支持的字段");
}

export function string(value: unknown, field: string, max = 200, allowEmpty = false) {
  if (typeof value !== "string" || value.length > max || (!allowEmpty && !value.trim()))
    return invalid(field, "必须为有效字符串，最长 " + max + " 字符");
  return value;
}

export function integer(value: unknown, field: string, min = 1, max = Number.MAX_SAFE_INTEGER) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > max)
    return invalid(field, "必须为 " + min + " 到 " + max + " 的整数");
  return value;
}

export function numericString(
  value: string,
  field: string,
  min = 1,
  max = Number.MAX_SAFE_INTEGER,
) {
  if (!/^\d+$/.test(value)) return invalid(field, "必须为整数");
  return integer(Number(value), field, min, max);
}

export function bool(value: unknown, field: string) {
  if (typeof value !== "boolean") return invalid(field, "必须为布尔值");
  return value;
}

export function money(value: unknown, field: string) {
  if (
    typeof value !== "string" ||
    !/^\d{1,7}(?:\.\d{1,2})?$/.test(value) ||
    Number(value) > 1_000_000
  )
    return invalid(field, "必须为非负十进制金额字符串（最多两位小数）");
  return value;
}

export function list<T>(
  value: unknown,
  field: string,
  max: number,
  convert: (item: unknown, field: string) => T,
): T[] {
  if (!Array.isArray(value) || value.length > max)
    return invalid(field, "必须为数组，最多 " + max + " 项");
  return value.map((item, index) => convert(item, field + "[" + index + "]"));
}

export function enumValue<T extends string>(
  value: unknown,
  field: string,
  allowed: readonly T[],
): T {
  if (typeof value !== "string" || !allowed.includes(value as T))
    return invalid(field, "必须为 " + allowed.join(" / "));
  return value as T;
}

export function assetUrl(value: unknown, field: string) {
  const url = string(value, field, 2048);
  if (
    url.startsWith("/") &&
    !url.startsWith("//") &&
    !url.includes("\\") &&
    !/[\u0000-\u001f]/.test(url)
  )
    return url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" && !parsed.username && !parsed.password) return url;
  } catch {}
  return invalid(field, "必须为本站资源路径或 HTTPS 地址");
}

export function localMediaUrl(value: unknown, field: string) {
  const url = string(value, field, 2048);
  if (!/^\/api\/customization\/media\/[\w-]+$/.test(url))
    return invalid(field, "必须为本站媒体文件地址");
  return url;
}

/** Legacy editor payloads are opaque JSON with an explicitly versioned
 * renderer format. Prevent dangerous property names and unbounded recursion
 * at the new boundary while leaving semantic checks to existing domain. */
export function jsonObject(value: unknown, field: string): JsonObject {
  const result = object(value, field);
  const stack: { value: unknown; depth: number }[] = [{ value, depth: 0 }];
  while (stack.length) {
    const { value: next, depth } = stack.pop()!;
    if (depth > 64) return invalid(field, "JSON 结构过深");
    if (next === null || typeof next === "string" || typeof next === "boolean") continue;
    if (typeof next === "number" && Number.isFinite(next)) continue;
    if (Array.isArray(next)) {
      for (const child of next) stack.push({ value: child, depth: depth + 1 });
      continue;
    }
    if (!next || typeof next !== "object") return invalid(field, "必须为合法 JSON");
    for (const [key, child] of Object.entries(next)) {
      if (["__proto__", "constructor", "prototype"].includes(key))
        return invalid(field, "JSON 包含不支持的属性");
      stack.push({ value: child, depth: depth + 1 });
    }
  }
  return result as JsonObject;
}
