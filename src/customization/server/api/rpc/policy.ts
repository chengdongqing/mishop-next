import "server-only";
import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { customizationPermission } from "@pod/server/auth";
import { ApiError, MAX_REQUEST_BYTES, normalizeError } from "@pod/server/api/request-policy";
import type { ApiResult } from "@pod/contracts/api/v1";
const fail = (message: string, status = 400): never => {
  throw new ApiError(status === 413 ? "PAYLOAD_TOO_LARGE" : "BAD_REQUEST", message, status);
};
function checkMultipart(form: FormData) {
  let bytes = 0,
    count = 0;
  for (const [key, value] of form.entries()) {
    bytes +=
      Buffer.byteLength(key) +
      128 +
      (typeof value === "string"
        ? Buffer.byteLength(value)
        : value.size + Buffer.byteLength(value.name));
    if (++count > 1000 || bytes > MAX_REQUEST_BYTES) fail("请求过大", 413);
  }
}
export function readRpcForm(form: FormData | undefined): FormData {
  if (!(form instanceof FormData)) return fail("上传表单无效");
  return form;
}
/** Next already validates Server Action Origin vs Host; explicitly refuse cross-site
 * fetch metadata and check same-origin headers as defense in depth. Every named
 * action independently reauthorizes current MiShop session/catalog role. */
type Access = "read" | "edit";
async function invokeAuthorized<T>(
  access: Access,
  call: () => T | Promise<T>,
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
    const data = await call();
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

/** Direct Server Action input, validated after the same session/RBAC and origin
 * boundary. JSON DTOs retain their values/types; multipart is bounded and
 * forwarded unmodified. No synthetic URL parameters or HTTP request object. */
function normalizeBusinessInputs<T extends unknown[]>(inputs: T): T {
  if (inputs.length === 1 && inputs[0] instanceof FormData) {
    // Reuse the established FormData budget; no duplicate file decoding.
    checkMultipart(inputs[0]);
    return inputs;
  }
  if (inputs.some((input) => input instanceof FormData)) return fail("上传表单无效");
  let text: string | undefined;
  try {
    text = JSON.stringify(inputs);
  } catch {
    return fail("请求数据无效");
  }
  if (text === undefined) return fail("请求数据无效");
  if (Buffer.byteLength(text) > MAX_REQUEST_BYTES) return fail("请求过大", 413);
  const parsed = JSON.parse(text);
  if (!Array.isArray(parsed) || parsed.length !== inputs.length) return fail("请求参数无效");
  return parsed as T;
}

export function invokeBusinessRpc<T extends unknown[], R>(
  handler: (...args: T) => R | Promise<R>,
  access: Access,
  ...inputs: T
): Promise<ApiResult<R>> {
  return invokeAuthorized(access, () => handler(...normalizeBusinessInputs(inputs)));
}
