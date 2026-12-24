export const presentationTemplates = [
  { key: "legacy-ultra", name: "旧版 Ultra 演示模板（13 Ultra 素材）" },
] as const;
export function isRegisteredTemplate(mode?: string | null, template?: string | null) {
  return mode === "dynamic" && presentationTemplates.some((item) => item.key === template);
}
