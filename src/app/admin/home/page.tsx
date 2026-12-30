import { Suspense } from "react";
import { Bar } from "@/components/admin/admin-skeleton";
import { RouteSegmentedControl } from "@/components/ui/segmented-control";
import { RouteLoadingScope } from "@/components/ui/pagination/route-loading";
import HeroVisualEditor from "./hero-visual-editor";
import QuickLinksVisual, { QuickLinkCreate } from "./quick-links-visual";
import FloorVisualEditor from "./floor-visual-editor";
import NavigationVisualEditor from "./navigation-visual-editor";
import { BannerType } from "@/enums/banner";
import { getAdminT } from "@/i18n/admin/server";
import { readHomeContent } from "@/modules/admin/content";
import { getDatabase } from "@/infrastructure/database";
import { readFlashOffers } from "@/modules/flash-sale/read";
import { readLaunchCards } from "@/modules/product-launch/read";
import { first, type Query } from "@/lib/query";
import BannerList, { BannerCreate } from "./banner-list";
import { LayoutCreate } from "./layout-collection";
import { HomeContentLanguagePicker } from "./content-language";

export const metadata = { title: "首页管理 · 商城管理", robots: { index: false, follow: false } };
export default async function HomeManager({ searchParams }: { searchParams: Promise<Query> }) {
  const t = await getAdminT();
  const sections = [
    ["banners", t("home.ads")],
    ["navigation", t("home.navigation")],
    ["categories", t("home.heroCategories")],
    ["floors", t("home.floors")],
    ["quick", t("home.quick")],
  ] as const;

  const requested = first((await searchParams).view);
  const view = sections.find(([k]) => k === requested)?.[0] ?? "banners";
  const result = readHomeContent(view !== "banners");
  const destinations =
    view === "banners" || view === "navigation" || view === "floors" || view === "quick"
      ? result.then(bannerDestinations)
      : Promise.resolve([]);
  return (
    <section className="space-y-5 min-w-0">
      <header className="rounded-2xl border admin-page-hero admin-page-hero-soft p-6">
        <div className="flex flex-wrap justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold">{t("nav.home")}</h1>
          </div>
          <div
            id={
              view === "floors"
                ? "home-floor-actions"
                : view === "navigation"
                  ? "home-nav-actions"
                  : view === "categories"
                    ? "home-hero-actions"
                    : undefined
            }
            className={
              "flex flex-wrap items-center gap-2 " +
              (view === "floors" || view === "navigation" || view === "categories"
                ? "min-h-10 [@media(max-width:600px)]:w-full"
                : "")
            }
          >
            {view === "banners" && (
              <Suspense fallback={<Bar width="80px" height={36} />}>
                <CreateBanner destinations={destinations} />
              </Suspense>
            )}
            {view !== "banners" &&
              view !== "floors" &&
              view !== "navigation" &&
              view !== "categories" && (
                <Suspense fallback={<Bar width="80px" height={36} />}>
                  <CreateLayout result={result} view={view} destinations={destinations} />
                </Suspense>
              )}
          </div>
        </div>
      </header>
      <RouteLoadingScope>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 overflow-x-auto pb-1">
            <RouteSegmentedControl
              className="max-w-none!"
              label={t("nav.home")}
              value={view}
              options={sections.map(([value, label], index) => ({
                value,
                label: (
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    {label}
                    <Suspense fallback={<Bar width="20px" height={14} />}>
                      <Count result={result} index={index} />
                    </Suspense>
                  </span>
                ),
                href: value === "banners" ? "/admin/home" : "/admin/home?view=" + value,
              }))}
            />
          </div>
          <HomeContentLanguagePicker />
        </div>
        <Suspense
          key={view}
          fallback={
            <div>
              <div className="grid gap-4 p-5" aria-busy="true">
                {[0, 1, 2].map((i) => (
                  <Bar key={i} width="100%" height={56} />
                ))}
              </div>
            </div>
          }
        >
          <Content result={result} view={view} destinations={destinations} />
        </Suspense>
      </RouteLoadingScope>
    </section>
  );
}
type HomeData = ReturnType<typeof readHomeContent>;
async function CreateLayout({
  result,
  view,
  destinations,
}: {
  result: HomeData;
  view: string;
  destinations: Destinations;
}) {
  if (view === "quick") return <QuickLinkCreate destinations={await destinations} />;
  const data = await result;
  return (
    <LayoutCreate
      data={data}
      destinations={await destinations}
      resource={view === "navigation" ? "nav" : view === "categories" ? "hero" : "quickLink"}
    />
  );
}
type Destinations = Promise<{ value: string; label: string; parentId?: number }[]>;
async function bannerDestinations(data: Awaited<HomeData>) {
  const db = getDatabase();
  const [t, flash, launch] = await Promise.all([
    getAdminT(),
    readFlashOffers(db),
    readLaunchCards(db),
  ]);
  return [
    { value: "/", label: t("home.destinationHome") },
    { value: "/search", label: t("home.destinationSearch") },
    { value: "/videos", label: t("home.destinationVideo") },
    ...(flash.length ? [{ value: "/#flash-sale-title", label: t("home.destinationFlash") }] : []),
    ...(launch.length
      ? [{ value: "/#product-launch-heading", label: t("home.destinationLaunch") }]
      : []),
    ...data.categoryOptions.map((c) => ({
      value: "/category/" + c.id,
      label: c.name,
      parentId: c.parentId,
    })),
    ...launch.map((p) => ({
      value: "/products/" + encodeURIComponent(p.slug ?? String(p.id)) + "/buy",
      label: p.name,
    })),
    ...flash.map((p) => ({
      value: "/flash-sale/" + p.id,
      label: p.title + " · " + p.name + " · " + p.skuName,
    })),
  ];
}
async function CreateBanner({ destinations }: { destinations: Destinations }) {
  return <BannerCreate destinations={await destinations} />;
}
async function Count({ result, index }: { result: HomeData; index: number }) {
  const data = await result;
  return [
    data.ads.filter((ad) => ad.type !== BannerType.HOME_BRICK),
    data.navs,
    data.hero,
    data.bricks,
    data.quickLinks,
  ][index].length;
}
async function Content({
  result,
  view,
  destinations,
}: {
  result: HomeData;
  view: string;
  destinations: Destinations;
}) {
  const data = await result;
  if (view === "banners") return <BannerList ads={data.ads} destinations={await destinations} />;
  if (view === "categories") return <HeroVisualEditor data={data} />;
  if (view === "floors") return <FloorVisualEditor data={data} destinations={await destinations} />;
  if (view === "quick") return <QuickLinksVisual data={data} destinations={await destinations} />;
  return <NavigationVisualEditor data={data} destinations={await destinations} />;
}
