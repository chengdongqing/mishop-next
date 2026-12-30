import { canonicalTranslations, type ContentTranslations } from "./content-translations";
import type { LayoutHeroCategoryItemType as HeroType } from "@/enums/layout";

export type HeroDraftItem = { type: HeroType; id: number };
export type DraftHeroCategory = {
  id: number;
  name: string;
  translations?: ContentTranslations | null;
  items: HeroDraftItem[];
};
export type HeroDraft = DraftHeroCategory[];

export function heroSnapshot(data: {
  hero: { id: number; name: string; translations?: ContentTranslations | null }[];
  heroItems: { parentId: number; type: HeroType; associatedId: number }[];
}): HeroDraft {
  return data.hero.map(({ id, name, translations }) => ({
    id,
    name,
    ...(canonicalTranslations(translations)
      ? { translations: canonicalTranslations(translations) }
      : {}),
    items: data.heroItems
      .filter((item) => item.parentId === id)
      .map((item) => ({ type: item.type, id: item.associatedId })),
  }));
}
export const heroItemKey = (item: HeroDraftItem) => item.type + ":" + item.id;
const comparable = (a: HeroDraft) =>
  a.map((row) => ({
    id: row.id,
    name: row.name,
    items: row.items,
    translations: canonicalTranslations(row.translations),
  }));
export const sameHeroDraft = (a: HeroDraft, b: HeroDraft) =>
  JSON.stringify(comparable(a)) === JSON.stringify(comparable(b));
