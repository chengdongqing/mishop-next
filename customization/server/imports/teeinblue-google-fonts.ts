import type { TeeinblueImportWarning } from "../../contracts/api/imports";
import type { createGoogleFontsService } from "../google-fonts.ts";
import { id, records, type RecordValue } from "./teeinblue-source.ts";
import { sourceFontMetadata } from "./teeinblue-text.ts";

type Service = Pick<ReturnType<typeof createGoogleFontsService>, "variants" | "asset">;
export type ImportedGoogleFont = {
  family: string;
  variant: string;
  fontUrl: string;
};
export type ImportedGoogleFonts = ReadonlyMap<string, ImportedGoogleFont>;
const MAX_FONT_REQUESTS = 32;
const MAX_FONT_TIME = 3 * 60_000;
const localFont = /^\/api\/customization\/google-font\/([a-f0-9]{64})$/;
const variantPattern = /^(?:regular|italic|[1-9][0-9]{0,3}(?:italic)?)$/;
const normalizeFamily = (family: string) => family.normalize("NFKC").trim().toLowerCase();
type FontRequest = {
  key: string;
  family: string;
  variant: string;
  item: string;
};
const warning = (
  warnings: TeeinblueImportWarning[],
  code: string,
  item: string,
  message: string,
) => {
  if (warnings.length < 1000) warnings.push({ code, item, message });
};
export function googleFontRequest(layer: RecordValue) {
  const font = sourceFontMetadata(layer);
  if (
    !font.google ||
    typeof font.active.family !== "string" ||
    font.active.family.length > 150 ||
    /[\u0000-\u001f\u007f]/.test(font.active.family)
  )
    return undefined;
  const family = font.active.family.normalize("NFKC").trim();
  if (!family || family.length > 150) return undefined;
  const variant = font.variantProvided
    ? typeof font.active.variant === "string"
      ? font.active.variant.trim()
      : undefined
    : "regular";
  if (!variant || !variantPattern.test(variant)) return undefined;
  return {
    key: normalizeFamily(family) + "\u0000" + variant,
    family,
    variant,
    defaulted: !font.variantProvided,
  };
}
/** Scan only active text/paragraph typography, never raw source font URLs or
 * arbitrary names in labels. Requests are deduplicated per exact family/variant. */
export function planImportedGoogleFonts(
  config: RecordValue,
  warnings: TeeinblueImportWarning[],
): FontRequest[] {
  const requests = new Map<string, FontRequest>();
  const omitted = new Set<string>();
  let limited = false;
  for (const art of records(config.artworks))
    for (const template of records(art.data))
      for (const layer of records(template.layers)) {
        if (layer.type !== "text" && layer.type !== "paragraph") continue;
        const font = sourceFontMetadata(layer);
        if (!font.google) continue;
        const item = "layer " + id(layer.id);
        const request = googleFontRequest(layer);
        if (!request) {
          warning(
            warnings,
            "google-font-declaration",
            item,
            "Google 字体名称或明确字型无效，未猜测替代字型",
          );
          continue;
        }
        if (request.defaulted && !omitted.has(request.key)) {
          warning(
            warnings,
            "google-font-variant-default",
            item,
            "来源未声明 Google 字型，使用目录中的 regular；请核对",
          );
          omitted.add(request.key);
        }
        if (requests.has(request.key)) continue;
        if (requests.size >= MAX_FONT_REQUESTS) {
          limited = true;
          continue;
        }
        requests.set(request.key, {
          key: request.key,
          family: request.family,
          variant: request.variant,
          item,
        });
      }
  if (limited)
    warning(
      warnings,
      "google-font-count",
      "campaign",
      "Google 字体请求超过单次上限，剩余字体保留占位",
    );
  return [...requests.values()];
}
/** Existing Google service verifies the exact catalog family/variant and
 * persists validated bytes. No provider URLs/keys/error messages are stored. */
export async function resolveImportedGoogleFonts(
  requests: readonly FontRequest[],
  service: Service,
  warnings: TeeinblueImportWarning[],
  onProgress: (done: number, total: number, succeeded: number) => Promise<void> = async () => {},
): Promise<ImportedGoogleFonts> {
  const resolved = new Map<string, ImportedGoogleFont>();
  let done = 0,
    succeeded = 0,
    providerUnavailable = false;
  const deadline = Date.now() + MAX_FONT_TIME;
  const catalogByFamily = new Map<string, Awaited<ReturnType<Service["variants"]>> | null>();
  const boundedRequests = requests.slice(0, MAX_FONT_REQUESTS);
  await onProgress(0, boundedRequests.length, 0);
  for (const request of boundedRequests) {
    try {
      if (providerUnavailable || Date.now() >= deadline) {
        warning(
          warnings,
          "google-font-skipped",
          request.item,
          "Google 字体服务不可用或超时，保留占位",
        );
        continue;
      }
      const key = normalizeFamily(request.family);
      let catalog = catalogByFamily.get(key);
      if (catalog === undefined) {
        try {
          catalog = await service.variants(request.family);
          catalogByFamily.set(key, catalog);
        } catch (error) {
          catalogByFamily.set(key, null);
          if ((error as { status?: number })?.status !== 404) providerUnavailable = true;
          throw error;
        }
      }
      if (!catalog || normalizeFamily(catalog.family) !== key) {
        warning(
          warnings,
          "google-font-family",
          request.item,
          "Google 官方目录没有精确字体，保留占位",
        );
        continue;
      }
      const url = catalog.files[request.variant];
      const match = typeof url === "string" ? localFont.exec(url) : null;
      if (!catalog.variants.includes(request.variant) || !match) {
        warning(
          warnings,
          "google-font-variant",
          request.item,
          "Google 官方目录没有声明字型，未替换为相近字型",
        );
        continue;
      }
      await service.asset(match[1], true);
      resolved.set(request.key, {
        family: catalog.family,
        variant: request.variant,
        fontUrl: url,
      });
      succeeded++;
    } catch {
      warning(
        warnings,
        "google-font-unavailable",
        request.item,
        "Google 官方字体未能验证或保存，保留占位；未请求源站字体",
      );
    } finally {
      done++;
      await onProgress(done, boundedRequests.length, succeeded);
    }
  }
  return resolved;
}
