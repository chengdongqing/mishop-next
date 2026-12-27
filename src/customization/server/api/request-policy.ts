import "server-only";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { customizationPermission, validOrigin } from "@pod/server/auth";
import { DomainError } from "@pod/server/domain";
import { GoogleFontsError } from "@pod/server/google-fonts";
import { MusicCatalogError } from "@pod/server/music-catalog";
import type { ApiErrorCode, ApiIssue, ApiResult } from "@pod/contracts/api/v1";

export const MAX_REQUEST_BYTES = 20 * 1024 * 1024;
export const noCache = { "Cache-Control": "no-store" };

export interface RequestInfo {
  request: Request;
  admin: boolean;
  scope: "admin" | "design" | "anonymous";
}
function declaredBodyTooLarge(request: Request, limit: number) {
  return Number(request.headers.get("content-length") || 0) > limit;
}

export class ApiError extends Error {
  constructor(
    public readonly code: ApiErrorCode,
    message: string,
    public readonly status: number,
    public readonly issues?: ApiIssue[],
  ) {
    super(message);
  }
}

type RouteContext<P> = { params: Promise<P> };
export type ApiRequest<P> = RequestInfo & { params: P; requestId: string };
type EndpointOptions = {
  public?: boolean;
  successStatus?: number;
  requiresEdit?: boolean;
  maxBodyBytes?: number;
};

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);
const statusCode = (status: number): ApiErrorCode =>
  status === 401
    ? "UNAUTHORIZED"
    : status === 403
      ? "FORBIDDEN"
      : status === 404
        ? "NOT_FOUND"
        : status === 405
          ? "METHOD_NOT_ALLOWED"
          : status === 409
            ? "CONFLICT"
            : status === 413
              ? "PAYLOAD_TOO_LARGE"
              : status === 415
                ? "UNSUPPORTED_MEDIA_TYPE"
                : status === 429
                  ? "TOO_MANY_REQUESTS"
                  : status >= 500
                    ? "SERVICE_UNAVAILABLE"
                    : "BAD_REQUEST";

export function normalizeError(error: unknown, requestId: string): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof GoogleFontsError)
    return new ApiError(statusCode(error.status), error.message, error.status);
  if (error instanceof DomainError) {
    // DomainError is still a legacy message-only error. The new boundary
    // recognizes the existing exact missing-resource cases pending typed
    // domain errors, without changing their legacy wire behavior.
    if (["记录不存在", "活动未发布或不存在"].includes(error.message))
      return new ApiError("NOT_FOUND", error.message, 404);
    if (
      [
        "分类仍包含设计",
        "请先删除子分类",
        "设计仍被营销活动使用",
        "商品仍被营销活动使用",
        "提交标识已使用",
        "无效的订单状态",
      ].includes(error.message)
    )
      return new ApiError("CONFLICT", error.message, 409);
    return new ApiError("BAD_REQUEST", error.message, 400);
  }
  if (error instanceof SyntaxError) return new ApiError("BAD_REQUEST", "请求数据无效", 400);
  if (error instanceof MusicCatalogError) return new ApiError("BAD_REQUEST", error.message, 400);
  // Avoid logging untrusted input, raw upstream URLs or credentials.
  console.error("POD API v1:", requestId, error instanceof Error ? error.name : "unknown");
  return new ApiError("SERVICE_UNAVAILABLE", "服务暂不可用，请检查数据库与配置", 503);
}

function v1Failure(error: unknown, requestId: string) {
  const value = normalizeError(error, requestId);
  return NextResponse.json<ApiResult<never>>(
    {
      ok: false,
      error: {
        code: value.code,
        message: value.message,
        requestId,
        ...(value.issues ? { issues: value.issues } : {}),
      },
    },
    { status: value.status, headers: { ...noCache, "X-Request-Id": requestId } },
  );
}

/** Use this boundary for every new explicit v1 handler. HTTP method selection
 * is Next's file-based routing; authentication belongs here, never in UI. */
export function endpoint<P extends Record<string, string> = Record<string, never>>(
  handle: (info: ApiRequest<P>) => unknown | Promise<unknown>,
  options: EndpointOptions = {},
) {
  return async (request: Request, context: RouteContext<P>): Promise<Response> => {
    const requestId = randomUUID();
    try {
      if (!safeMethods.has(request.method) && !validOrigin(request))
        throw new ApiError("FORBIDDEN", "请求来源不合法", 403);
      const permission = await customizationPermission();
      if (permission === "anonymous") throw new ApiError("UNAUTHORIZED", "请先登录 MiShop", 401);
      if (
        permission === "forbidden" ||
        ((options.requiresEdit || !safeMethods.has(request.method)) && permission !== "editor")
      )
        throw new ApiError("FORBIDDEN", "无定制设计读写权限", 403);
      // All mounted customization routes are private MiShop admin endpoints.
      const scope = "admin" as const;
      const admin = true;
      if (declaredBodyTooLarge(request, options.maxBodyBytes ?? MAX_REQUEST_BYTES))
        throw new ApiError("PAYLOAD_TOO_LARGE", "请求过大", 413);
      const data = await handle({
        request,
        admin,
        scope,
        params: await context.params,
        requestId,
      });
      if (data instanceof Response) {
        data.headers.set("X-Request-Id", requestId);
        data.headers.set("Cache-Control", "private, no-store");
        return data;
      }
      return NextResponse.json<ApiResult<unknown>>(
        { ok: true, data },
        {
          status: options.successStatus ?? 200,
          headers: { ...noCache, "X-Request-Id": requestId },
        },
      );
    } catch (error) {
      return v1Failure(error, requestId);
    }
  };
}

/** Bound actual request bytes too (Content-Length may be absent/untrusted). */
async function readBoundedBody(
  request: Request,
  limit = MAX_REQUEST_BYTES,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!request.body) throw new ApiError("BAD_REQUEST", "请求数据无效", 400);
  const reader = request.body.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel().catch(() => {});
        throw new ApiError("PAYLOAD_TOO_LARGE", "请求过大", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}
export function readZipBody(request: Request, limit: number) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/zip")
    throw new ApiError("UNSUPPORTED_MEDIA_TYPE", "请使用 application/zip", 415);
  return readBoundedBody(request, limit);
}
export async function readJson(request: Request): Promise<unknown> {
  const contentType = (request.headers.get("content-type") || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (contentType !== "application/json")
    throw new ApiError("UNSUPPORTED_MEDIA_TYPE", "请使用 application/json", 415);
  return JSON.parse(new TextDecoder().decode(await readBoundedBody(request)));
}

export async function readMultipart(request: Request): Promise<FormData> {
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data;"))
    throw new ApiError("UNSUPPORTED_MEDIA_TYPE", "请使用 multipart/form-data", 415);
  const bytes = await readBoundedBody(request);
  try {
    return await new Response(bytes, {
      headers: { "Content-Type": contentType },
    }).formData();
  } catch {
    throw new ApiError("BAD_REQUEST", "上传表单无效", 400);
  }
}
