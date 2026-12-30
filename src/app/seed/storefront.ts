import type { Transaction } from "@/infrastructure/database";
import { layoutQuickLinks } from "@/lib/schema";
import { seedBanners } from "./banners";
import { seedLayoutHeader, seedLayoutHeroCategories, seedLayoutBricks } from "./layouts";
import {
  seedProducts,
  seedProductSkus,
  seedProductCategories,
  seedProductLabels,
  seedProductLabelRelations,
} from "./products";
import { seedVideos } from "./videos";
import { seedTranslations } from "./translations";

const demoQuickLinks = [
  {
    title: "保障服务",
    icon: "https://cdn.cnbj1.fds.api.mi-img.com/mi-mall/82abdba456e8caaea5848a0cddce03db.png?w=48&h=48",
    href: "https://api.jr.mi.com/activity/scene/scenePCsearch.html?from=search",
    sortNo: 0,
  },
  {
    title: "企业团购",
    icon: "https://cdn.cnbj1.fds.api.mi-img.com/mi-mall/806f2dfb2d27978e33fe3815d3851fa3.png?w=48&h=48",
    href: "https://business.qiye.mi.com",
    sortNo: 10,
  },
  {
    title: "F码通道",
    icon: "https://cdn.cnbj1.fds.api.mi-img.com/mi-mall/eded6fa3b897a058163e2485532c4f10.png?w=48&h=48",
    href: "https://www.mi.com/order/fcode",
    sortNo: 20,
  },
  {
    title: "米粉卡",
    icon: "https://cdn.cnbj1.fds.api.mi-img.com/mi-mall/43a3195efa6a3cc7662efed8e7abe8bf.png?w=48&h=48",
    href: "https://10046.mi.com",
    sortNo: 30,
  },
  {
    title: "以旧换新",
    icon: "https://cdn.cnbj1.fds.api.mi-img.com/mi-mall/f4846bca6010a0deb9f85464409862af.png?w=48&h=48",
    href: "https://www.mi.com/a/h/16769.html",
    sortNo: 40,
  },
  {
    title: "话费充值",
    icon: "https://cdn.cnbj1.fds.api.mi-img.com/mi-mall/9a76d7636b08e0988efb4fc384ae497b.png?w=48&h=48",
    href: "https://recharge.10046.mi.com/",
    sortNo: 50,
  },
];

/** A real storefront begins with taxonomy and valid internal category links.
 * Sample catalog, imagery, stock, media, and commercial links require explicit demo opt-in. */
export async function seedStorefrontContent(db: Transaction, demo: boolean) {
  await seedProductCategories(db, demo);
  await seedProductLabels(db, demo);
  if (!demo) {
    await seedLayoutHeader(db, false);
    return;
  }
  await seedProducts(db);
  await seedProductSkus(db);
  await seedProductLabelRelations(db);
  await seedBanners(db);
  await seedVideos(db);
  await seedLayoutHeader(db, true);
  await seedLayoutHeroCategories(db);
  await seedLayoutBricks(db);
  await db.insert(layoutQuickLinks).values(
    demoQuickLinks.map((row) => ({
      ...row,
      translations: seedTranslations("layout_quick_links", { title: row.title }),
    })),
  );
}
