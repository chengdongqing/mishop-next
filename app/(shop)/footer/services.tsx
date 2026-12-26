import { PublicAnchor } from "@/contexts/public-route-locale";
import { getShopT } from "@/i18n/shop/server";
import clsx from "clsx";
import {
  ExchangePolicyIcon,
  GiftIcon,
  LocationIcon,
  ReturnPolicyIcon,
  ToolIcon,
} from "@/components/icons/store-services";

export default async function Services() {
  const t = await getShopT();
  return (
    <nav className="mx-auto w-full max-w-[var(--width-primary)] @container">
      <ul
        className={
          "grid grid-cols-5 items-center gap-y-3 border-b border-[var(--color-border)] py-6 @max-[760px]:grid-cols-3 @max-[480px]:grid-cols-2"
        }
      >
        {services.map((service, index) => {
          const Icon = service.icon;
          return (
            <li
              key={service.title}
              className={clsx("flex min-w-0 items-center justify-center px-3", {
                "border-s border-[var(--color-border)] @max-[760px]:border-s-0": index > 0,
              })}
            >
              <PublicAnchor
                href={service.href}
                rel={"nofollow"}
                target={"_blank"}
                className={
                  "hover:text-primary flex min-w-0 items-center gap-2 rounded-sm text-sm font-medium text-[var(--color-text-secondary)] transition-colors duration-200"
                }
              >
                <Icon className={"size-7 shrink-0"} />
                {t(service.title)}
              </PublicAnchor>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const services = [
  {
    title: "shopHome.repairBooking",
    icon: ToolIcon,
    href: "https://www.mi.com/service/aftersale/front",
  },
  {
    title: "shopHome.returnPolicy",
    icon: ReturnPolicyIcon,
    href: "https://www.mi.com/service/exchange#back",
  },
  {
    title: "shopHome.exchangePolicy",
    icon: ExchangePolicyIcon,
    href: "https://www.mi.com/service/exchange#back",
  },
  {
    title: "shopHome.freeShipping",
    icon: GiftIcon,
    href: "https://www.mi.com/service/buy/Postal%20policy",
  },
  {
    title: "shopHome.serviceNetwork",
    icon: LocationIcon,
    href: "https://www.mi.com/service/sitelist",
  },
] as const;
