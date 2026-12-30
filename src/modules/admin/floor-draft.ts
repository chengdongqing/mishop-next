import { canonicalTranslations, type ContentTranslations } from "./content-translations";
import type { TargetType } from "@/enums/banner";
import { BannerType } from "@/enums/banner";

export type DraftTab = {
  id: number;
  name: string;
  translations?: ContentTranslations | null;
  keyword: string;
  items: number[];
};
export type DraftAd = {
  id: number;
  src: string;
  href: string;
  target: TargetType;
  enabled: boolean;
};
export type DraftFloor = {
  id: number;
  name: string;
  translations?: ContentTranslations | null;
  tabs: DraftTab[];
  ads: DraftAd[];
};
export type FloorDraft = DraftFloor[];

export function floorSnapshot(data: {
  bricks: { id: number; name: string; translations?: ContentTranslations | null }[];
  tabs: {
    id: number;
    parentId: number;
    name: string;
    translations?: ContentTranslations | null;
    keyword: string | null;
  }[];
  tabItems: { parentId: number; productId: number }[];
  ads: (DraftAd & { type: BannerType; associatedId: number | null })[];
}): FloorDraft {
  return data.bricks.map((floor) => ({
    id: floor.id,
    name: floor.name,
    ...(canonicalTranslations(floor.translations)
      ? { translations: canonicalTranslations(floor.translations) }
      : {}),
    tabs: data.tabs
      .filter((tab) => tab.parentId === floor.id)
      .map((tab) => ({
        id: tab.id,
        name: tab.name,
        ...(canonicalTranslations(tab.translations)
          ? { translations: canonicalTranslations(tab.translations) }
          : {}),
        keyword: tab.keyword ?? "",
        items: data.tabItems
          .filter((item) => item.parentId === tab.id)
          .map((item) => item.productId),
      })),
    ads: data.ads
      .filter((ad) => ad.type === BannerType.HOME_BRICK && ad.associatedId === floor.id)
      .map(({ id, src, href, target, enabled }) => ({ id, src, href, target, enabled })),
  }));
}

const comparable = (a: FloorDraft) =>
  a.map((row) => ({
    id: row.id,
    name: row.name,
    translations: canonicalTranslations(row.translations),
    tabs: row.tabs.map((tab) => ({
      id: tab.id,
      name: tab.name,
      keyword: tab.keyword,
      items: tab.items,
      translations: canonicalTranslations(tab.translations),
    })),
    ads: row.ads,
  }));
export const sameFloorDraft = (a: FloorDraft, b: FloorDraft) =>
  JSON.stringify(comparable(a)) === JSON.stringify(comparable(b));
