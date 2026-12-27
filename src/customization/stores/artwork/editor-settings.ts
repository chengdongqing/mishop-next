export type EditorSettings = {
  showGrid: boolean;
  smartGuides: boolean;
  gridSnapping: boolean;
  showPreview: boolean;
  livePreview: boolean;
};

export const defaultEditorSettings: EditorSettings = {
  showGrid: true,
  smartGuides: true,
  gridSnapping: false,
  showPreview: true,
  livePreview: true,
};

export function readEditorSettings(): EditorSettings {
  try {
    const persisted =
      JSON.parse(localStorage.getItem("artworkEditor") || "{}")?.state?.settings || {};
    const known = Object.fromEntries(
      Object.keys(defaultEditorSettings)
        .filter((key) => typeof persisted[key] === "boolean")
        .map((key) => [key, persisted[key]]),
    );
    return { ...defaultEditorSettings, ...known };
  } catch {
    return { ...defaultEditorSettings };
  }
}
export function persistEditorSettings(settings: EditorSettings) {
  try {
    localStorage.setItem("artworkEditor", JSON.stringify({ state: { settings }, version: 0 }));
  } catch {}
}
