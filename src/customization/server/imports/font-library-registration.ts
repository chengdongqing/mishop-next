import { domain, rows } from "../domain.ts";
import type { Row, State } from "../seed.ts";

const fontTypes = new Set(["font/woff2", "font/woff", "font/otf", "font/ttf"]);
const localMedia = /^\/api\/customization\/media\/([a-f0-9-]{32,128})$/i;

/** The import downloader validates actual font bytes before recording media.
 * Only those verified admin assets may be added to the reusable font library. */
export function verifiedImportedFontUrls(state: State): Set<string> {
  return new Set(
    (state.records.media ?? [])
      .filter(
        (m) =>
          typeof m.key === "string" && fontTypes.has(m.mime) && m.upload_scope !== "storefront",
      )
      .map((m) => "/api/customization/media/" + m.key),
  );
}

export function registerImportedFont(
  state: State,
  name: unknown,
  url: unknown,
  verified: ReadonlySet<string>,
): boolean {
  if (typeof url !== "string" || !localMedia.test(url) || !verified.has(url)) return false;
  const library = rows(state, "custom_font");
  if (library.some((font) => font.url === url || font.url_append === url)) return false;
  const title = typeof name === "string" ? name.trim().slice(0, 250) : "";
  domain(state, "custom_font", "create", { name: title || "Imported font", url }, true);
  return true;
}

/** Register fonts referenced by the imported category options and custom-font
 * layers, with no duplicates or changes to the original design/category. */
export function registerImportedFonts(
  state: State,
  categoryIds: readonly number[],
  artworkIds: readonly number[],
  verified = verifiedImportedFontUrls(state),
): number {
  const selectedCategories = new Set(categoryIds);
  const fontCategories = new Set(
    (state.records.custom_font_category ?? [])
      .filter((c) => selectedCategories.has(Number(c.id)))
      .map((c) => Number(c.id)),
  );
  let added = 0;
  for (const option of state.records.custom_resource_relation ?? []) {
    if (option.type === "font" && fontCategories.has(Number(option.relation_id))) {
      if (
        registerImportedFont(
          state,
          option.origin_name || option.name,
          option.image_url || option.image,
          verified,
        )
      )
        added++;
    }
  }
  const selectedArtworks = new Set(artworkIds);
  for (const artwork of state.records.custom_template ?? []) {
    if (!selectedArtworks.has(Number(artwork.id))) continue;
    for (const template of [
      ...(artwork.templates ?? []),
      ...(artwork.simple_templates ?? []),
    ] as Row[]) {
      for (const layer of (template.layers ?? []) as Row[]) {
        if (
          (layer.type === "text" || layer.type === "paragraph") &&
          Number(layer.tools?.fontType) === 2 &&
          registerImportedFont(state, layer.tools?.fontFamily, layer.tools?.fontUrl, verified)
        )
          added++;
      }
    }
  }
  return added;
}
