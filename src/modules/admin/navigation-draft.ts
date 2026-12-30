import { canonicalTranslations, type ContentTranslations } from "./content-translations";
export type DraftNavigation = {
  id: number;
  name: string;
  translations?: ContentTranslations | null;
  href: string | null;
  items: number[];
};
export type NavigationDraft = DraftNavigation[];

export function navigationSnapshot(data: {
  navs: {
    id: number;
    name: string;
    translations?: ContentTranslations | null;
    href: string | null;
  }[];
  navItems: { parentId: number; productId: number }[];
}): NavigationDraft {
  return data.navs.map(({ id, name, href, translations }) => ({
    id,
    name,
    ...(canonicalTranslations(translations)
      ? { translations: canonicalTranslations(translations) }
      : {}),
    href,
    items: data.navItems.filter((item) => item.parentId === id).map((item) => item.productId),
  }));
}
const comparable = (a: NavigationDraft) =>
  a.map((row) => ({
    id: row.id,
    name: row.name,
    href: row.href,
    items: row.items,
    translations: canonicalTranslations(row.translations),
  }));
export const sameNavigationDraft = (a: NavigationDraft, b: NavigationDraft) =>
  JSON.stringify(comparable(a)) === JSON.stringify(comparable(b));
