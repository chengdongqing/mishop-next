import { PublicAnchor } from "@/contexts/public-route-locale";
import type { ShopKey } from "@/i18n/shop/messages";
import { getShopT } from "@/i18n/shop/server";
import { ChatBubbleLeftEllipsisIcon } from "@heroicons/react/24/solid";

export default function Links() {
  return (
    <div className={"mx-auto w-full max-w-[var(--width-primary)] @container"}>
      <div className="flex items-start gap-8 py-10 @max-[900px]:flex-col @max-[900px]:px-4">
        <Left />
        <Right />
      </div>
    </div>
  );
}

async function Left() {
  const t = await getShopT();
  return (
    <nav
      className={
        "grid min-w-0 flex-1 grid-cols-5 gap-6 ps-4 @max-[900px]:w-full @max-[900px]:ps-0 @max-[650px]:grid-cols-3 @max-[420px]:grid-cols-2"
      }
    >
      {links.map((link) => (
        <dl key={link.title} className={"min-w-0"}>
          <dt
            className={
              "mb-4 text-sm font-semibold leading-relaxed text-[var(--color-text-primary)]"
            }
          >
            {t(link.title)}
          </dt>
          {link.children.map((child) => (
            <dd key={child.title} className={"mt-2.5 leading-relaxed"}>
              <PublicAnchor
                rel={"nofollow"}
                target={"_blank"}
                href={child.href}
                className={
                  "hover:text-primary inline-block rounded-sm text-xs text-[var(--color-text-secondary)] transition-colors duration-200"
                }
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
    <div
      className={
        "flex w-1/5 min-w-0 shrink-0 flex-col items-center gap-6 border-s border-[var(--color-border)] ps-6 pe-4 @max-[900px]:w-full @max-[900px]:flex-row @max-[900px]:flex-wrap @max-[900px]:justify-center @max-[900px]:border-s-0 @max-[900px]:border-t @max-[900px]:ps-0 @max-[900px]:pe-0 @max-[900px]:pt-6"
      }
    >
      <div className="w-full text-center @max-[900px]:w-auto">
        <p className="text-primary text-xl font-semibold tabular-nums">950816</p>
        <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
          {t("shopHome.serviceHours")}
        </p>
        <ChatButton />
      </div>
      <div className={"w-full text-center @max-[900px]:w-auto"}>
        <p className="text-primary text-xl font-semibold tabular-nums">950818</p>
        <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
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
      type="button"
      className="text-primary mt-3 inline-flex min-h-9 min-w-[120px] cursor-pointer items-center justify-center gap-1.5 rounded-[var(--control-radius)] border border-[var(--action-text)] px-3 py-1.5 text-xs font-medium transition-colors duration-200 hover:border-[var(--action-bg)] hover:bg-[var(--action-bg)] hover:text-white"
    >
      <ChatBubbleLeftEllipsisIcon className={"inline size-4 shrink-0"} />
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
