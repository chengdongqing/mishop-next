import { Result } from "@/lib/result";
import { parseMiProductResponse } from "./mi-product-response";

function productIdFromLink(link: string) {
  if (link.length > 4096 || !URL.canParse(link)) return null;
  const url = new URL(link);
  if (url.username || url.password) return null;
  const path = url.origin + url.pathname.replace(/\/$/, "");
  if (
    path !== "https://www.mi.com/shop/buy/detail" &&
    path !== "https://api2.order.mi.com/product/view"
  )
    return null;
  const ids = url.searchParams.getAll("product_id");
  return ids.length === 1 && /^[1-9]\d{0,15}$/.test(ids[0]) ? ids[0] : null;
}

export async function readMiProductLink(link: string) {
  const id = productIdFromLink(link);
  if (!id) return Result.fail("请填写有效的小米商品购买页或接口链接");
  const endpoint = new URL("https://api2.order.mi.com/product/view");
  endpoint.search = new URLSearchParams({
    product_id: id,
    version: "2",
    t: String(Math.floor(Date.now() / 1000)),
  }).toString();
  const failure = "无法读取小米商品，请重试或粘贴接口 JSON";
  try {
    const response = await fetch(endpoint, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: {
        Accept: "application/json",
        Origin: "https://www.mi.com",
        Referer: "https://www.mi.com/shop/buy/detail?product_id=" + id,
      },
    });
    if (!response.ok || !response.body) return Result.fail(failure);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let size = 0;
    let text = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8 * 1024 * 1024) {
        await reader.cancel();
        return Result.fail("商品 JSON 超过 8 MB，请确认只包含一个商品响应");
      }
      text += decoder.decode(value, { stream: true });
    }
    const mapped = parseMiProductResponse(JSON.parse(text + decoder.decode()));
    if (!mapped.ok) return mapped;
    if (mapped.data.source !== "mi:" + id) return Result.fail(failure);
    return mapped;
  } catch {
    return Result.fail(failure);
  }
}
