import type { TargetType } from "@/enums/banner";
import { BannerType } from "@/enums/banner";

export type DraftTab = { id: number; name: string; keyword: string; items: number[] };
export type DraftAd = {
  id: number;
  src: string;
  href: string;
  target: TargetType;
  enabled: boolean;
};
export type DraftFloor = { id: number; name: string; tabs: DraftTab[]; ads: DraftAd[] };
export type FloorDraft = DraftFloor[];

export function floorSnapshot(data: {
  bricks: { id: number; name: string }[];
  tabs: { id: number; parentId: number; name: string; keyword: string | null }[];
  tabItems: { parentId: number; productId: number }[];
  ads: (DraftAd & { type: BannerType; associatedId: number | null })[];
}): FloorDraft {
  return data.bricks.map((floor) => ({
    id: floor.id,
    name: floor.name,
    tabs: data.tabs
      .filter((tab) => tab.parentId === floor.id)
      .map((tab) => ({
        id: tab.id,
        name: tab.name,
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

export const sameFloorDraft = (first: FloorDraft, second: FloorDraft) =>
  JSON.stringify(first) === JSON.stringify(second);
