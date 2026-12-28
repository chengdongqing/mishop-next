import type { LayoutHeroCategoryItemType as HeroType } from "@/enums/layout";

export type HeroDraftItem = { type: HeroType; id: number };
export type DraftHeroCategory = { id: number; name: string; items: HeroDraftItem[] };
export type HeroDraft = DraftHeroCategory[];

export function heroSnapshot(data: {
  hero: { id: number; name: string }[];
  heroItems: { parentId: number; type: HeroType; associatedId: number }[];
}): HeroDraft {
  return data.hero.map(({ id, name }) => ({
    id,
    name,
    items: data.heroItems
      .filter((item) => item.parentId === id)
      .map((item) => ({ type: item.type, id: item.associatedId })),
  }));
}
export const heroItemKey = (item: HeroDraftItem) => item.type + ":" + item.id;
export const sameHeroDraft = (a: HeroDraft, b: HeroDraft) =>
  JSON.stringify(a) === JSON.stringify(b);
