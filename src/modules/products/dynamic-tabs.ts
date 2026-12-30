import { z } from "zod";
import type { DynamicProductTab } from "@/types/product";
import { dynamicTemplateId, MAX_DYNAMIC_PAGE_ID } from "./presentation";
import { dynamicTabTranslationsSchema } from "./localization-schema";
export const MAX_DYNAMIC_TABS = 12;
import { validDynamicTabSlug } from "./dynamic-tab-route";
export { validDynamicTabSlug, dynamicTabPath, dynamicTabSlugFromPath } from "./dynamic-tab-route";
/** Allocate once at tab creation. Names and order can change without changing URL. */
export function allocateDynamicTabSlug(
  tabs: readonly Pick<DynamicProductTab, "slug">[],
  preferred?: "specs",
) {
  const used = new Set(tabs.map((tab) => tab.slug));
  if (!tabs.length) return "overview";
  if (preferred === "specs" && !used.has("specs")) return "specs";
  let slug: string;
  do {
    slug = "section-" + crypto.randomUUID();
  } while (used.has(slug));
  return slug;
}
export const dynamicTabsInput = z
  .array(
    z.object({
      slug: z.string().refine(validDynamicTabSlug, "标签访问标识无效或被保留"),
      label: z.string().trim().min(1, "请填写标签名称").max(50),
      translations: dynamicTabTranslationsSchema,
      pageId: z.number().int().positive().max(MAX_DYNAMIC_PAGE_ID),
    }),
  )
  .max(MAX_DYNAMIC_TABS)
  .superRefine((tabs, ctx) => {
    if (new Set(tabs.map((t) => t.slug)).size !== tabs.length)
      ctx.addIssue({ code: "custom", message: "标签访问标识重复" });
  });
export function primaryDynamicTab(tabs: DynamicProductTab[]) {
  return tabs.find((tab) => tab.slug === "overview") ?? tabs[0];
}
export function configuredDynamicTabs(
  template?: string | null,
  tabs?: DynamicProductTab[],
): DynamicProductTab[] {
  if (tabs?.length) return tabs;
  const id = dynamicTemplateId(template);
  return id ? [{ slug: "overview", label: "概述", pageId: id }] : [];
}
