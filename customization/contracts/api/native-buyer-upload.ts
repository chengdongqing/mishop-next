/** Only the buyer image modes supported by the authenticated host and immutable print path. */
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const flag = (value: unknown) => value === true || value === 1 || value === "1" || value === "true";
export function isNativeBuyerUploadLayer(raw: unknown): boolean {
  const layer = record(raw),
    p = record(layer.property),
    config = record(p.imageUpload);
  const effects = record(config.imageEffectSet);
  return (
    layer.type === "image" &&
    Number(record(p.individuation_image).option) === 3 &&
    [1, 2].includes(Number(config.type)) &&
    !flag(config.useCutOut) &&
    !flag(record(config.customShape).enabled) &&
    !(Array.isArray(effects.imageEffects) && effects.imageEffects.length) &&
    !(Array.isArray(effects.imageEffectList) && effects.imageEffectList.length)
  );
}
export const nativeUploadIdValid = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{32}$/.test(value);
export type NativeUploadCrop = { left: number; top: number; width: number; height: number };
