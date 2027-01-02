import { notification } from "@pod/utils/notification";
import type { ApiErrorCode, ApiResult } from "@pod/contracts/api/v1";

/** On success the UI adapter returns real RPC data; failures throw. No fabricated
 * status code, message or timestamp. */
export type ActionData<T> = { ok: true; data: T };

export interface Page<T> {
  rows: T[];
  total: number;
}

export interface PageRequest {
  limit?: number;
  page?: number;
  orderBy?: string;
  orderType?: "asc" | "desc";
}

export class RpcResponseError extends Error {
  constructor(
    message: string,
    public readonly code: ApiErrorCode,
  ) {
    super(message);
    this.name = "RpcResponseError";
  }
}
function rejectResponse(message: string, code: ApiErrorCode, conflictAsWarning = false): never {
  if (conflictAsWarning && code === "CONFLICT")
    notification?.warning({ message: "提示", description: message });
  else notification?.error({ message: "错误", description: message });
  throw new RpcResponseError(message, code);
}

/** Abort only the local waiter: a submitted Server Action may still complete. */
export async function awaitRpc<T>(
  invoke: () => Promise<T>,
  options?: { signal?: AbortSignal; timeout?: number },
): Promise<T> {
  if (options?.signal?.aborted) throw new DOMException("Aborted", "AbortError");
  const signal = options?.signal;
  if (!signal && !options?.timeout) return invoke();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort: (() => void) | undefined;
  try {
    const canceled = new Promise<never>((_, reject) => {
      abort = () => reject(new DOMException("Aborted", "AbortError"));
      signal?.addEventListener("abort", abort, { once: true });
      if (signal?.aborted) abort();
      if (options?.timeout)
        timer = setTimeout(() => reject(new Error("请求超时")), options.timeout);
    });
    return await Promise.race([Promise.resolve().then(invoke), canceled]);
  } finally {
    if (timer) clearTimeout(timer);
    if (abort) signal?.removeEventListener("abort", abort);
  }
}
export async function requestRpc<T, U>(
  invoke: () => Promise<ApiResult<T>>,
  adapt: (value: T) => U,
  options?: { signal?: AbortSignal; timeout?: number; conflictAsWarning?: boolean },
): Promise<ActionData<U>> {
  let res: ApiResult<T>;
  try {
    res = await awaitRpc(invoke, options);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    const message = error instanceof Error ? error.message : "请求失败";
    notification?.error({ message: "操作失败", description: message });
    throw new Error(message);
  }
  if (!res.ok)
    rejectResponse(res.error.message || "操作失败", res.error.code, options?.conflictAsWarning);
  return { ok: true, data: adapt(res.data) };
}
