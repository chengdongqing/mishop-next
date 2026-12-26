import { PublicAnchor } from "@/contexts/public-route-locale";
import type { ShopKey } from "@/i18n/shop/messages";
import { getShopT } from "@/i18n/shop/server";
import { ChatBubbleLeftEllipsisIcon } from "@heroicons/react/24/solid";
import clsx from "clsx";

export default function Links() {
  return (
    <div className={"w-primary flex py-10"}>
      <Left />
      <div className={"h-[80px] border-r-1 border-r-[var(--color-border)]"} />
      <Right />
    </div>
  );
}

async function Left() {
  const t = await getShopT();
  return (
    <nav className={"flex flex-1 justify-center"}>
      {links.map((link) => (
        <dl key={link.title} className={"w-[160px]"}>
          <dt className={"mb-[26px] text-[var(--color-text-primary)]"}>{t(link.title)}</dt>
          {link.children.map((child) => (
            <dd key={child.title} className={"mt-[10px]"}>
              <PublicAnchor
                rel={"nofollow"}
                target={"_blank"}
                href={child.href}
                className={"hover:text-primary text-xs text-[var(--color-text-muted)]"}
              >
                {t(child.title)}
              </PublicAnchor>
            </dd>
          ))}
        </dl>
      ))}
    </nav>
  );
}

async function Right() {
  const t = await getShopT();
  return (
    <div className={"flex w-[245px] flex-col items-center"}>
      <div className="mb-6 text-center">
        <p className="text-primary text-[22px]">950816</p>
        <p className="text-xs">{t("shopHome.serviceHours")}</p>
        <ChatButton />
      </div>
      <div className={"w-[200px] text-center"}>
        <p className="text-primary text-[22px]">950818</p>
        <p className="text-xs">
          {t("shopHome.serviceHours")}
          <br />
          <span className={"my-1 inline-block"}>{t("shopHome.phoneApplicable")}</span>
          <br />
          {t("shopHome.tvApplicable")}
        </p>
        <ChatButton />
      </div>
    </div>
  );
}

async function ChatButton() {
  const t = await getShopT();
  return (
    <button
      className={clsx(
        "text-primary mt-2 inline-flex h-[30px] w-[120px] cursor-pointer items-center justify-center border border-[var(--color-primary)] text-xs",
        "duration-200 hover:bg-[var(--action-bg)] hover:text-white",
      )}
    >
      <ChatBubbleLeftEllipsisIcon className={"mr-1 inline w-3.5"} />
      {t("shopHome.liveSupport")}
    </button>
  );
}

type LinkType = {
  title: ShopKey;
  children: {
    title: ShopKey;
    href?: string;
  }[];
};

const links: LinkType[] = [
  {
    title: "shopHome.shoppingGuide",
    children: [
      {
        title: "shopHome.phones",
        href: "https://www.mi.com/search?keyword=%E6%89%8B%E6%9C%BA",
      },
      {
        title: "shopHome.tv",
        href: "https://www.mi.com/search?keyword=%E7%94%B5%E8%A7%86",
      },
      {
        title: "shopHome.laptop",
        href: "https://www.mi.com/search?keyword=%E7%AC%94%E8%AE%B0%E6%9C%AC",
      },
      {
        title: "shopHome.tablets",
        href: "https://www.mi.com/search?keyword=%E5%B9%B3%E6%9D%BF",
      },
      {
        title: "shopHome.wearables",
        href: "https://www.mi.com/search?keyword=%E6%99%BA%E8%83%BD%E7%A9%BF%E6%88%B4",
      },
      {
        title: "shopHome.headphones",
        href: "https://www.mi.com/search?keyword=%E8%80%B3%E6%9C%BA",
      },
      {
        title: "shopHome.appliances",
        href: "https://www.mi.com/search?keyword=%E5%AE%B6%E7%94%B5",
      },
      {
        title: "shopHome.routers",
        href: "https://www.mi.com/search?keyword=%E8%B7%AF%E7%94%B1%E5%99%A8",
      },
      {
        title: "shopHome.speakers",
        href: "https://www.mi.com/search?keyword=%E9%9F%B3%E7%AE%B1",
      },
      {
        title: "shopHome.accessories",
        href: "https://www.mi.com/search?keyword=%E9%85%8D%E4%BB%B6",
      },
    ],
  },
  {
    title: "shopHome.serviceCenter",
    children: [
      {
        title: "shopHome.applyAfterSales",
        href: "https://www.mi.com/service/aftersale/front",
      },
      {
        title: "shopHome.afterSalesPolicy",
        href: "https://www.mi.com/service/exchange#phone",
      },
      {
        title: "shopHome.repairPrice",
        href: "https://www.mi.com/service/materialprice",
      },
      {
        title: "shopHome.trackOrder",
        href: "https://www.mi.com/user/orderList",
      },
      {
        title: "shopHome.tradeIn",
        href: "https://www.mi.com/a/h/16769.html",
      },
      {
        title: "shopHome.protection",
        href: "https://api.jr.mi.com/activity/scene/scenePCsearch.html?from=search",
      },
      {
        title: "shopHome.authenticity",
        href: "https://www.mi.com/service/imei",
      },
      {
        title: "shopHome.verifyFCode",
        href: "https://www.mi.com/order/fcode",
      },
    ],
  },
  {
    title: "shopHome.retailStores",
    children: [
      {
        title: "shopHome.miHome",
        href: "https://www.mi.com/service/mihome/list",
      },
      {
        title: "shopHome.serviceLocations",
        href: "https://www.mi.com/service/sitelist",
      },
      {
        title: "shopHome.authorizedStores",
        href: "https://www.mi.com/service/family-location",
      },
    ],
  },
  {
    title: "shopHome.aboutXiaomi",
    children: [
      {
        title: "shopHome.learnXiaomi",
        href: "https://www.mi.com/about/",
      },
      {
        title: "shopHome.joinXiaomi",
        href: "https://hr.xiaomi.com/",
      },
      {
        title: "shopHome.investorRelations",
        href: "https://ir.mi.com/zh-hans",
      },
      {
        title: "shopHome.sustainability",
        href: "https://www.mi.com/csr",
      },
      {
        title: "shopHome.ethicsReporting",
        href: "https://www.mi.com/integrity",
      },
    ],
  },
  {
    title: "shopHome.followUs",
    children: [
      {
        title: "shopHome.weibo",
        href: "https://weibo.com/xiaomishangcheng",
      },
      {
        title: "shopHome.wechat",
      },
      {
        title: "shopHome.contactUs",
        href: "https://www.mi.com/about/contact/",
      },
      {
        title: "shopHome.foundation",
        href: "https://www.mi.com/foundation/index",
      },
    ],
  },
];
