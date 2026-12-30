import { mediaLimit, mediaType } from "@/modules/media/media-types";
import { PageRequest } from "@/types/common";
import { CityItem } from "@/types/user";

// 空值占位符
export const EmptyValue = "--";

// 日期格式
export const DateFormat = "YYYY-MM-DD";
export const DateTimeFormat = "YYYY-MM-DD HH:mm";

/**
 * 创建商品访问地址
 */
export function createProductUrl(product: { id: number; slug?: string | null }) {
  return "/products/" + encodeURIComponent(product.slug || String(product.id));
}

/**
 * 格式化金额
 * 自动加分隔符
 */
export function formatAmount(value: unknown = 0) {
  return typeof value === "number" || typeof value === "string"
    ? Number(value)
        .toString()
        .replace(/\B(?=(\d{3})+(?!\d))/g, ",")
    : EmptyValue;
}

/** Download an image in the browser. Never proxy a user-supplied URL through the server. */
export async function downloadImage(src: string) {
  if (typeof window === "undefined") throw new Error("Browser required");
  const source = new URL(src, window.location.href);
  if (!["http:", "https:"].includes(source.protocol) || source.username || source.password)
    throw new Error("Unsupported image URL");

  const response = await fetch(source.href, {
    credentials: source.origin === window.location.origin ? "same-origin" : "omit",
    mode: "cors",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(30_000),
  });
  const mime = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
  const format = mediaType(mime, "image");
  const limit = mediaLimit("image");
  if (
    !response.ok ||
    !format ||
    !response.body ||
    Number(response.headers.get("content-length")) > limit
  ) {
    await response.body?.cancel().catch(() => {});
    throw new Error("Invalid image response");
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw new Error("Image too large");
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  if (!format.signature(bytes)) throw new Error("Invalid image bytes");

  const stem =
    (source.pathname.split("/").pop() || "image")
      .replace(/\.[a-zA-Z0-9]+$/, "")
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 100) || "image";
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const link = document.createElement("a");
  link.download = `${stem}.${format.ext}`;
  link.href = url;
  link.hidden = true;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    // Allow the browser to start writing before releasing the Blob.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/**
 * 创建分页元信息
 */
export function createPaginationMeta(request: PageRequest, total: number) {
  const requestedSize = request?.size ?? 10;
  const size =
    Number.isSafeInteger(requestedSize) && requestedSize > 0 ? Math.min(requestedSize, 100) : 10;
  const requestedPage = request?.page ?? 1;
  const page =
    Number.isSafeInteger(requestedPage) &&
    requestedPage > 0 &&
    Number.isSafeInteger((requestedPage - 1) * size)
      ? requestedPage
      : 1;
  const offset = (page - 1) * size;
  const pages = Math.ceil(total / size);

  return {
    page,
    size,
    offset,
    pages,
  };
}

/**
 * 休眠指定时长
 */
export function sleep(ms: number = 2000) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 手机号脱敏
 */
export function maskPhone(phone: string | null | undefined) {
  if (!phone) return "";
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`;
}

/**
 * 邮箱脱敏
 */
export function maskEmail(email: string) {
  const [local, domain] = email.split("@");
  if (!domain) return "****";
  if (local.length <= 4) return `****@${domain}`;
  const prefix = local.slice(0, 2);
  const suffix = local.slice(-2);
  return `${prefix}****${suffix}@${domain}`;
}

/**
 * 格式化地址
 */
export function displayAddress(city: CityItem[] | undefined) {
  return city?.map((item) => item.name).join(" ");
}
