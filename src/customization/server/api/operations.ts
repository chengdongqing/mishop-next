import "server-only";
import { accessState } from "@pod/server/store";
import { domain, domainCollections, DomainError, isRead } from "@pod/server/domain";
import { createPersonalizedOrder } from "@pod/server/orders";
import { musicCatalog } from "@pod/server/music-catalog";
import { googleFonts } from "@pod/server/google-fonts-instance";
import type { Row } from "@pod/server/seed";
import { saveArtworkPreviews } from "./media-operations";

/** Explicit application operations use this compatibility bridge until the
 * legacy string-dispatched domain is split by resource. No HTTP paths here. */
export async function runDomain(table: string, action: string, input: Row, admin: boolean) {
  if (table === "custom_template" && (action === "create" || action === "update") && admin)
    await saveArtworkPreviews(input);
  return accessState(
    !isRead(action),
    (state) => domain(state, table, action, input, admin),
    domainCollections(table),
  );
}

export async function createOrder(input: Row) {
  return accessState(true, (state) => createPersonalizedOrder(state, input), [
    ...domainCollections("product"),
    "media",
    "orders",
  ]);
}

export async function importArtwork(file: File, categoryId: number, enableTranslation: boolean) {
  if (!(file instanceof File) || file.size > 8 * 1024 * 1024)
    throw new DomainError("请选择设计 JSON 文件");
  if (enableTranslation) throw new DomainError("自动翻译未配置，请关闭后导入");
  let data: Row;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new DomainError("仅支持本项目导出的设计 JSON");
  }
  if (
    !data ||
    !Array.isArray(data.templates) ||
    !data.templates.every(
      (t: unknown) =>
        typeof t === "object" && t !== null && "layers" in t && Array.isArray(t.layers),
    ) ||
    !data.width ||
    !data.high
  )
    throw new DomainError("设计文件格式不正确");
  // Deliberately preserve the legacy import flow's exact transaction scope.
  const result = (await accessState(true, (state) =>
    domain(
      state,
      "custom_template",
      "create",
      {
        ...data,
        category_id: categoryId,
        status: "0",
        publish: false,
      },
      true,
    ),
  )) as Row;
  return { id: Number(result.id), mode: "synchronous" as const };
}

export const googleFontFamilies = (name: unknown) => googleFonts.families(name);
export const googleFontVariants = (family: unknown) => googleFonts.variants(family);
export const recommendedMusic = () => musicCatalog.recommended();
export const searchMusic = (input: Row, signal: AbortSignal) => musicCatalog.search(input, signal);

export async function downloadGoogleFont(id: string, admin: boolean) {
  const font = await googleFonts.asset(id, admin);
  return new Response(new Uint8Array(font.bytes), {
    headers: {
      "Content-Type": font.mime,
      "Content-Length": String(font.bytes.byteLength),
      "Cache-Control": "private,no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
