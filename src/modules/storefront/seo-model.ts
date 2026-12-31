export const seoLimits = { siteTitle: 120, metaTitle: 200, metaDescription: 500 };
export type SeoSettings = Record<keyof typeof seoLimits, string>;
export const defaultSeo: SeoSettings = { siteTitle: "", metaTitle: "", metaDescription: "" };

export function parseSeo(input: unknown): SeoSettings | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const result = { ...defaultSeo };
  for (const key of Object.keys(seoLimits) as (keyof SeoSettings)[]) {
    const value = (input as Record<string, unknown>)[key];
    if (typeof value !== "string" || value.length > seoLimits[key]) return null;
    result[key] = value.trim();
  }
  return result;
}

export function homeSeo(settings: SeoSettings, fallback: string) {
  const site = settings.siteTitle || fallback;
  return {
    title: settings.metaTitle || site,
    description: settings.metaDescription || site,
    ...(settings.siteTitle ? { applicationName: site } : {}),
  };
}

export function seoScope(value: unknown) {
  if (value === "global") return "global";
  if (typeof value !== "string" || !/^(product|category):[1-9]\d{0,9}$/.test(value)) return null;
  return Number(value.split(":")[1]) <= 2147483647 ? value : null;
}
export function pageSeo(
  global: SeoSettings,
  local: SeoSettings,
  fallback: string,
  name: string,
  content?: string | null,
  label?: string,
) {
  const brand = global.siteTitle || fallback;
  let title = local.metaTitle || name;
  for (const separator of [" · ", " - ", " | ", " – ", " — "]) {
    if (title.endsWith(separator + brand)) {
      title = title.slice(0, -separator.length - brand.length);
      break;
    }
  }
  if (label && label !== title) title += " · " + label;
  if (title !== brand) title += " · " + brand;
  return {
    title,
    description: local.metaDescription || content?.trim() || global.metaDescription || name,
  };
}
