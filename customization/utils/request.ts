import { notification } from "@pod/utils/notification";
import axios, { AxiosRequestConfig } from "axios";
import type { ApiResult } from "@pod/contracts/api/v1";

export interface ApiResponse<T = unknown> {
  code: number;
  data?: T;
  status?: string;
  msg: string;
  time: string;
}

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

const axiosInstance = axios.create({
  baseURL: "/api/customization",
  timeout: 300000,
});

async function fetchResponse<T>(config: AxiosRequestConfig) {
  try {
    return await axiosInstance.request<T>(config);
  } catch (error) {
    // A component intentionally closing/cancelling a request is not an error
    // to surface to the user.
    if (axios.isCancel(error)) throw error;
    const message = axios.isAxiosError<{
      msg?: string;
      error?: { message?: string };
    }>(error)
      ? error.response?.data?.error?.message || error.response?.data?.msg || error.message
      : "请求失败";
    notification?.error({ message: "操作失败", description: message });
    throw new Error(message);
  }
}

function rejectResponse(message: string): never {
  notification?.error({ message: "错误", description: message });
  throw new Error(message);
}

/** The existing buyer upload transport is deliberately separate from private
 * design-admin actions; merged host has no mounted buyer upload endpoint.
 * Do not elevate it to admin upload or silently open anonymous storage. */
export async function requestExistingBuyerUpload<T, U>(
  form: FormData,
  adapt: (value: T) => U,
): Promise<ApiResponse<U>> {
  const { data: res } = await fetchResponse<ApiResult<T>>({
    url: "/v1/storefront/assets",
    method: "POST",
    data: form,
  });
  if (!res.ok) rejectResponse(res.error?.message || "操作失败");
  return { code: 1, data: adapt(res.data), msg: "success", time: new Date().toISOString() };
}
/** Abort only the local waiter: a submitted Server Action may still complete. */
export async function awaitRpc<T>(
  invoke: () => Promise<T>,
  options?: { signal?: AbortSignal; timeout?: number },
): Promise<T> {
  if (options?.signal?.aborted) throw new DOMException("Aborted", "AbortError");
  const signal = options?.signal;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort: (() => void) | undefined;
  try {
    return await Promise.race([
      invoke(),
      new Promise<never>((_, reject) => {
        abort = () => reject(new DOMException("Aborted", "AbortError"));
        signal?.addEventListener("abort", abort, { once: true });
        if (options?.timeout)
          timer = setTimeout(() => reject(new Error("请求超时")), options.timeout);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    if (abort) signal?.removeEventListener("abort", abort);
  }
}
export async function requestRpc<T, U>(
  invoke: () => Promise<ApiResult<unknown>>,
  adapt: (value: T) => U,
  options?: { signal?: AbortSignal; timeout?: number },
): Promise<ApiResponse<U>> {
  let res: ApiResult<unknown>;
  try {
    res = await awaitRpc(invoke, options);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    const message = error instanceof Error ? error.message : "请求失败";
    notification?.error({ message: "操作失败", description: message });
    throw new Error(message);
  }
  if (!res.ok) rejectResponse(res.error.message || "操作失败");
  return { code: 1, data: adapt(res.data as T), msg: "success", time: new Date().toISOString() };
}
