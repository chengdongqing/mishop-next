import "server-only";
import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { customizationPermission } from "@pod/server/auth";
import { ApiError, MAX_REQUEST_BYTES, normalizeError } from "@pod/server/api/request-policy";
import type { ApiResult } from "@pod/contracts/api/v1";
export type RpcQuery = Readonly<Record<string, string | number | boolean | null | undefined>>;
export type RpcArgs = {
  params?: Readonly<Record<string, string | number | undefined>>;
  query?: RpcQuery;
  body?: unknown;
  form?: FormData;
};
export type RpcContext = {
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
  form: FormData | undefined;
  admin: true;
};
export type RpcHandler<T> = (input: RpcContext) => T | Promise<T>;
export const defineProcedure = <T>(handler: RpcHandler<T>): RpcHandler<T> => handler;
const fail = (message: string, status = 400): never => {
  throw new ApiError(status === 413 ? "PAYLOAD_TOO_LARGE" : "BAD_REQUEST", message, status);
};
function plainRecord(value: unknown): Record<string, unknown> {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)
  )
    return fail("请求数据无效");
  return value as Record<string, unknown>;
}
function normalizeArgs(args: RpcArgs): RpcContext {
  plainRecord(args);
  const params: Record<string, string> = Object.create(null),
    query = new URLSearchParams();
  for (const [key, value] of Object.entries(plainRecord(args.params ?? {}))) {
    if (
      !/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(key) ||
      !(typeof value === "string" || (typeof value === "number" && Number.isFinite(value))) ||
      String(value).length > 2048
    )
      fail("请求参数无效");
    params[key] = String(value);
  }
  for (const [key, value] of Object.entries(plainRecord(args.query ?? {}))) {
    if (value == null) continue;
    if (
      !/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(key) ||
      !(
        typeof value === "string" ||
        typeof value === "boolean" ||
        (typeof value === "number" && Number.isFinite(value))
      ) ||
      String(value).length > 4096
    )
      fail("查询参数无效");
    query.set(key, String(value));
  }
  if (query.toString().length > 32_768) fail("查询参数过大", 413);
  let body: unknown = undefined;
  if (args.body !== undefined) {
    let text: string | undefined;
    try {
      text = JSON.stringify(args.body);
    } catch {
      fail("请求数据无效");
    }
    if (text === undefined) throw new ApiError("BAD_REQUEST", "请求数据无效", 400);
    if (Buffer.byteLength(text) > MAX_REQUEST_BYTES) fail("请求过大", 413);
    body = JSON.parse(text);
  }
  if (args.form !== undefined) {
    if (!(args.form instanceof FormData) || args.body !== undefined) fail("上传表单无效");
    let bytes = 0,
      count = 0;
    for (const [key, value] of args.form.entries()) {
      bytes +=
        Buffer.byteLength(key) +
        128 +
        (typeof value === "string"
          ? Buffer.byteLength(value)
          : value.size + Buffer.byteLength(value.name));
      if (++count > 1000 || bytes > MAX_REQUEST_BYTES) fail("请求过大", 413);
    }
  }
  return { params, query, body, form: args.form, admin: true };
}
export function readRpcForm(form: FormData | undefined): FormData {
  if (!(form instanceof FormData)) return fail("上传表单无效");
  return form;
}
/** Next already validates Server Action Origin vs Host; explicitly refuse cross-site
 * fetch metadata and check same-origin headers as defense in depth. Every named
 * action independently reauthorizes current MiShop session/catalog role. */
export async function invokeRpc<T>(
  handler: RpcHandler<T>,
  access: "read" | "edit",
  args: RpcArgs = {},
): Promise<ApiResult<T>> {
  const requestId = randomUUID();
  try {
    const h = await headers();
    const origin = h.get("origin"),
      host = h.get("host");
    if (
      h.get("sec-fetch-site") === "cross-site" ||
      (origin &&
        (!host ||
          new URL(origin).host !== host ||
          (h.get("x-forwarded-proto") &&
            new URL(origin).protocol !== h.get("x-forwarded-proto") + ":")))
    )
      throw new ApiError("FORBIDDEN", "请求来源不合法", 403);
    const permission = await customizationPermission();
    if (permission === "anonymous") throw new ApiError("UNAUTHORIZED", "请先登录 MiShop", 401);
    if (permission === "forbidden" || (access === "edit" && permission !== "editor"))
      throw new ApiError("FORBIDDEN", "无定制设计读写权限", 403);
    const data = await handler(normalizeArgs(args));
    if (data instanceof Response) throw new Error("RPC cannot return a binary Response");
    return { ok: true, data };
  } catch (error) {
    const e = normalizeError(error, requestId);
    return {
      ok: false,
      error: {
        code: e.code,
        message: e.message,
        requestId,
        ...(e.issues ? { issues: e.issues } : {}),
      },
    };
  }
}
