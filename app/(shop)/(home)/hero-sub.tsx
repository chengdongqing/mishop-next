import { PublicAnchor } from "@/contexts/public-route-locale";
import { BannerType } from "@/enums/banner";
import { findQuickLinks } from "@/services/layout";
import { findBannersByType } from "@/services/banners";
import Image from "next/image";
import { Suspense } from "react";

export default function HeroSub() {
  return (
    <section
      data-shop-hero-sub
      className={"w-primary mb-5 flex gap-[var(--grid-gap)] mt-4 h-[170px]"}
    >
      <Suspense fallback={<div className="h-full w-[234px] rounded-xl bg-[#5f5750]" />}>
        <Channels />
      </Suspense>
      <Suspense fallback={<PromotionsSkeleton />}>
        <Promotions />
      </Suspense>
    </section>
  );
}

async function Channels() {
  const channels = await findQuickLinks();
  return (
    <ul
      className={
        "grid grid-cols-3 overflow-hidden rounded-xl bg-[#5f5750] h-full w-[234px] shrink-0"
      }
    >
      {channels.map((channel) => (
        <li
          key={channel.id}
          className="relative before:absolute before:end-2 before:top-0 before:h-px before:w-[62px] before:bg-[#665e57] before:content-[''] after:absolute after:end-0 after:top-2 after:h-[70px] after:w-px after:bg-[#665e57] after:content-['']"
        >
          <PublicAnchor
            href={channel.href}
            target={channel.target}
            rel="noopener noreferrer nofollow"
            className={
              "flex h-full w-full flex-col items-center justify-center text-xs text-white opacity-75 duration-200 hover:opacity-100"
            }
          >
            <Image
              unoptimized
              src={channel.icon}
              alt={channel.title}
              width={24}
              height={24}
              className={"mb-1"}
            />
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
