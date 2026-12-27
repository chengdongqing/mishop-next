import type { LayoutBrick, LayoutHeroCategory } from "@/types/layout";
import type { Banner as BannerModel } from "@/types/banner";
import { getShopT } from "@/i18n/shop/server";
import Loading from "@/components/ui/loading";
import ToolBar from "@/components/ui/tool-bar";
import { BannerType } from "@/enums/banner";
import { findBannersByType } from "@/modules/storefront/content";
import { Suspense } from "react";
import Banner from "./banner";
import Bricks, { BrickSkeleton } from "./bricks";
import Hero, { HeroSkeleton } from "./hero";
import HeroSub from "./hero-sub";
import ProductLaunchSection from "./product-launch-section";
import FlashSalePreview from "./flash-sale-preview";
import Videos from "./videos";

export default async function HomeContent({
  hero,
  bricks,
}: {
  hero?: { banners: BannerModel[]; categories: LayoutHeroCategory[] };
  bricks?: LayoutBrick[];
} = {}) {
  const t = await getShopT();
  const banners = findBannersByType(BannerType.HOME_BANNER, 2);

  return (
    <>
      <h1 className="sr-only">{t("shopHome.homeTitle")}</h1>
      <Suspense fallback={<HeroSkeleton />}>
        <Hero prepared={hero} />
      </Suspense>
      <HeroSub />
      <FlashSalePreview />
      <ProductLaunchSection />
      <div className={"bg-primary"}>
        <Suspense>
          <Campaign banners={banners} index={0} />
        </Suspense>
        <Suspense fallback={<BrickSkeleton />}>
          <Bricks prepared={bricks} />
        </Suspense>
        <Suspense>
          <Campaign banners={banners} index={1} />
        </Suspense>
        <Suspense fallback={<Loading className={"h-[289]"} />}>
          <Videos />
        </Suspense>
      </div>
      <ToolBar />
    </>
  );
}

async function Campaign({
  banners,
  index,
}: {
  banners: ReturnType<typeof findBannersByType>;
  index: number;
}) {
  const banner = (await banners)[index];
  return banner ? <Banner banner={banner} /> : null;
}
