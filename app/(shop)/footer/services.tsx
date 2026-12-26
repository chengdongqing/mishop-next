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
    <nav>
      <ul
        className={"w-primary flex h-[80px] items-center border-b-1 border-b-[var(--color-border)]"}
      >
        {services.map((service, index) => {
          const Icon = service.icon;
          return (
            <li
              key={t(service.title)}
              className={clsx("flex flex-1 justify-center", {
                "border-r-1 border-r-[var(--color-border)]": index < services.length - 1,
              })}
            >
              <PublicAnchor
                href={service.href}
                rel={"nofollow"}
                target={"_blank"}
                className={
                  "hover:text-primary flex items-center text-base text-[var(--color-text-secondary)] duration-200"
                }
              >
                <Icon className={"mr-1 h-8 w-8"} />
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
