import type { FontSource } from "../core/fonts.js";
import type { RenderRequest } from "../core/renderer.js";
import type { TextLayer } from "../core/scene.js";

export interface ResolvedFontFace {
  family: string;
  source: FontSource;
  weight: string;
  style: "normal" | "italic";
}
export interface ResolvedTextFont {
  layer: TextLayer;
  faces: ReadonlyArray<ResolvedFontFace>;
}
const hash = (s: string) => {
  let a = 2166136261,
    b = 5381;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619);
    b = Math.imul(b, 33) ^ c;
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
};
const weightValue = (v: string | number) => {
  const value = String(v === "normal" ? 400 : v === "bold" ? 700 : v);
  if (!/^\d+(?:\s+\d+)?$/.test(value)) return "400";
  return value;
};
function sourceCss(url: string, format?: FontSource["format"]) {
  return (
    "url(" + JSON.stringify(url) + ")" + (format ? " format(" + JSON.stringify(format) + ")" : "")
  );
}
export class BrowserFontResources {
  private cache = new Map<string, Promise<FontFace>>();
  private disposed = false;
  async resolve(layer: TextLayer, request: RenderRequest): Promise<ResolvedTextFont> {
    if (!request.fonts && !layer.fontAssetId) return { layer, faces: [] };
    if (this.disposed) throw Error("Font resources disposed");
    const family = layer.fontFamily ?? "sans-serif",
      style = layer.fontStyle ?? "normal";
    const weights = [
      ...new Set([
        layer.fontWeight ?? "normal",
        ...(layer.runs ?? []).map((r) => r.fontWeight ?? layer.fontWeight ?? "normal"),
      ]),
    ];
    const sources = await Promise.all(
      weights.map(async (weight) => {
        const source: FontSource | undefined = layer.fontAssetId
          ? await request.assets.resolve(layer.fontAssetId)
          : await request.fonts!.resolve({ family, weight, style });
        return source?.url
          ? { source, weight: weightValue(source.weight ?? weight), style: source.style ?? style }
          : undefined;
      }),
    );
    if (request.signal?.aborted || this.disposed)
      throw new DOMException("Font resolution cancelled", "AbortError");
    const provided = sources.filter((s): s is NonNullable<typeof s> => !!s);
    if (!provided.length) return { layer, faces: [] };
    // Use the same private alias for all resolved font weights. Distinct URL sets
    // cannot silently overwrite an already-loaded family with the same name.
    const alias =
      "RLFont-" +
      hash(JSON.stringify([family, provided.map((v) => [v.source.url, v.weight, v.style])]));
    const faces: ResolvedFontFace[] = provided
      .map((v) => ({ ...v, family: alias }))
      .filter(
        (v, i, a) =>
          a.findIndex(
            (x) => x.source.url === v.source.url && x.weight === v.weight && x.style === v.style,
          ) === i,
      );
    await Promise.all(faces.map((face) => this.load(face)));
    if (request.signal?.aborted || this.disposed)
      throw new DOMException("Font resolution cancelled", "AbortError");
    return { layer: { ...layer, fontFamily: alias }, faces };
  }
  private load(face: ResolvedFontFace) {
    const key = JSON.stringify([face.family, face.weight, face.style, face.source.url]);
    let existing = this.cache.get(key);
    if (existing) return existing;
    const font = new FontFace(face.family, sourceCss(face.source.url, face.source.format), {
      weight: face.weight,
      style: face.style,
    });
    existing = font
      .load()
      .then((loaded) => {
        if (this.disposed) throw Error("Font resources disposed");
        document.fonts.add(loaded);
        return loaded;
      })
      .catch((error) => {
        this.cache.delete(key);
        throw error;
      });
    this.cache.set(key, existing);
    return existing;
  }
  dispose() {
    this.disposed = true;
    for (const p of this.cache.values())
      void p.then(
        (face) => document.fonts.delete(face),
        () => {},
      );
    this.cache.clear();
  }
}
/** Browser export must include the binary font, not merely a local URL. */
export function fontFaceCss(face: ResolvedFontFace, url = face.source.url) {
  return (
    "@font-face{font-family:" +
    JSON.stringify(face.family) +
    ";src:" +
    sourceCss(url, face.source.format) +
    ";font-weight:" +
    face.weight +
    ";font-style:" +
    face.style +
    ";}"
  );
}
