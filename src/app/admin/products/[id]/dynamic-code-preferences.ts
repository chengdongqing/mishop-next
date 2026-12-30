export type DynamicCodePreferences = {
  appearance?: "light" | "dark";
  fontSize: number;
  autoBuild?: boolean;
};
export const MIN_CODE_FONT_SIZE = 11;
export const MAX_CODE_FONT_SIZE = 40;
export const defaultCodePreferences: DynamicCodePreferences = { fontSize: 14, autoBuild: true };
function key(userId?: number) {
  return typeof userId === "number" && Number.isSafeInteger(userId) && userId > 0
    ? "mishop:admin:dynamic-code-editor:v1:" + userId
    : undefined;
}
export function readCodePreferences(storage: Storage, userId?: number): DynamicCodePreferences {
  const id = key(userId);
  if (!id) return defaultCodePreferences;
  try {
    const raw = storage.getItem(id);
    if (!raw) return defaultCodePreferences;
    const value = JSON.parse(raw);
    const appearance =
      value?.appearance === "light" || value?.appearance === "dark" ? value.appearance : undefined;
    const fontSize =
      Number.isInteger(value?.fontSize) &&
      value.fontSize >= MIN_CODE_FONT_SIZE &&
      value.fontSize <= MAX_CODE_FONT_SIZE
        ? value.fontSize
        : 14;
    return {
      appearance,
      fontSize,
      autoBuild: value?.autoBuild !== false,
    };
  } catch {
    return defaultCodePreferences;
  }
}
export function saveCodePreferences(
  storage: Storage,
  userId: number | undefined,
  preferences: DynamicCodePreferences,
) {
  const id = key(userId);
  if (!id) return;
  try {
    storage.setItem(id, JSON.stringify(preferences));
  } catch {
    /* local cache only */
  }
}
