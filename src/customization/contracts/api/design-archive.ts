/** Shared transport ceiling; the archive reader still verifies every ZIP entry and digest. */
export const maxDesignArchiveMiB = 100;
export const maxDesignArchiveBytes = maxDesignArchiveMiB * 1024 * 1024;

/** Public preview slugs and localization keys; the archives themselves are
 * private and served only by the authenticated design-archive GET endpoint. */
export const designTemplates = [
  { slug: "wallet-craft", title: "nativeLibrary.templateWallet" },
  { slug: "neon-sign", title: "nativeLibrary.templateNeon" },
  { slug: "photo-memory", title: "nativeLibrary.templatePhoto" },
  { slug: "type-calendar", title: "nativeLibrary.templateCalendar" },
] as const;
export type DesignTemplate = (typeof designTemplates)[number];
export type DesignTemplateSlug = DesignTemplate["slug"];
export function isDesignTemplateSlug(value: string): value is DesignTemplateSlug {
  return designTemplates.some(({ slug }) => slug === value);
}
