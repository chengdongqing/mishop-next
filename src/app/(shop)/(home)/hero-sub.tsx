import { getLocale } from "next-intl/server";
import { PublicAnchor } from "@/contexts/public-route-locale";
import { BannerType } from "@/enums/banner";
import { findBannersByType, findQuickLinks } from "@/modules/storefront/content";
import Image from "next/image";
import { Suspense } from "react";

export default function HeroSub() {
  return (
    <section
      data-shop-hero-sub
      className={"w-primary mb-5 flex gap-[var(--grid-gap)] mt-4 h-[170px]"}
    >
      <Suspense fallback={<div data-quick-links-panel />}>
        <Channels />
      </Suspense>
      <Suspense fallback={<PromotionsSkeleton />}>
        <Promotions />
      </Suspense>
    </section>
  );
}

async function Channels() {
  const channels = await findQuickLinks(await getLocale());
  return (
    <ul data-quick-links-panel data-columns={channels.length > 4 ? 3 : channels.length > 1 ? 2 : 1}>
      {channels.map((channel) => (
        <li key={channel.id} data-quick-links-cell>
          <PublicAnchor
            href={channel.href}
            target={channel.target}
            rel="noopener noreferrer nofollow"
            data-quick-links-content
          >
            <Image unoptimized src={channel.icon} alt={channel.title} width={24} height={24} />
            <span>{channel.title}</span>
          </PublicAnchor>
        </li>
      ))}
    </ul>
  );
}

async function Promotions() {
  const promotions = await findBannersByType(BannerType.HOME_HERO_SUB, 3);

  return (
    <ul className={"flex min-w-0 flex-1 gap-[var(--grid-gap)]"}>
      {promotions.map((promo) => (
        <li
          key={promo.src}
          className={
            "overflow-hidden rounded-xl cursor-pointer duration-200 hover:shadow-[var(--shadow-card)] focus-within:shadow-[var(--shadow-card)]"
          }
        >
          <PublicAnchor href={promo.href} target={promo.target} rel="noopener noreferrer nofollow">
            <Image src={promo.src} alt={""} width={317} height={170} unoptimized />
          </PublicAnchor>
        </li>
      ))}
    </ul>
  );
}

function PromotionsSkeleton() {
  return (
    <ul className={"flex min-w-0 flex-1 gap-[var(--grid-gap)]"}>
      {[...Array(3)].map((_, index) => (
        <li
          key={index}
          className={
            "h-[170px] w-[317px] rounded-xl animate-pulse bg-[var(--color-border)] motion-reduce:animate-none"
          }
        />
      ))}
    </ul>
  );
}
