import { getLocale } from "next-intl/server";
import { BannerType } from "@/enums/banner";
import { findBannersByType } from "@/services/banners";
import type { LayoutHeroCategory } from "@/types/layout";
import type { Banner } from "@/types/banner";
import { findHeroCategories } from "@/services/layout";
import HeroCarousel from "./hero-carousel";
import CategoryBar from "./hero-category-bar";

export default async function Hero({
  prepared,
}: { prepared?: { banners: Banner[]; categories: LayoutHeroCategory[] } } = {}) {
  const [banners, categories] = prepared
    ? [prepared.banners, prepared.categories]
    : await Promise.all([
        findBannersByType(BannerType.HOME_HERO),
        findHeroCategories(await getLocale()),
      ]);

  if (!banners.length || !categories.length) {
    return null;
  }

  return (
    <section data-shop-hero className={"w-primary relative h-[460px]"}>
      <div className="h-[460px] overflow-hidden rounded-[var(--shop-card-radius)]">
        <HeroCarousel banners={banners} />
      </div>
      <CategoryBar categories={categories} />
    </section>
  );
}

export function HeroSkeleton() {
  return (
    <div
      className={
        "w-primary h-[460px] animate-pulse bg-[var(--color-border)] motion-reduce:animate-none"
      }
    />
  );
}
