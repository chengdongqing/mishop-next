import { Suspense } from "react";
import { Bar } from "@/components/admin/admin-skeleton";
import { RouteSegmentedControl } from "@/components/ui/segmented-control";
import { RouteLoadingScope } from "@/components/ui/pagination/route-loading";
import { AdminRouteRefreshButton } from "@/components/admin/collection-controls";
import { getAdminT } from "@/i18n/admin/server";
import Link from "next/link";
import { readHomeContent } from "@/modules/admin/content";
import { BannerType, TargetType } from "@/enums/banner";
import type { banners, layoutQuickLinks } from "@/lib/schema";
import { first, type Query } from "@/lib/query";
import ContentEdit, { type Field } from "./content-edit";
import ProductThumbnail from "../products/thumbnail";

export const metadata = { title: "首页管理 · 商城管理", robots: { index: false, follow: false } };
type Banner = typeof banners.$inferSelect;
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
  const result = readHomeContent();
  return (
    <section className="space-y-5 min-w-0">
      <header className="rounded-2xl border admin-page-hero admin-page-hero-soft p-6">
        <div className="flex flex-wrap justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold">{t("nav.home")}</h1>
            <p className="mt-2 text-sm text-neutral-600">{t("home.info")}</p>
          </div>
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="self-center rounded-lg border border-neutral-200 bg-white px-4 py-2 text-sm hover:bg-neutral-50"
          >
            {t("home.preview")}
          </Link>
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
          <AdminRouteRefreshButton />
        </div>
        <Suspense
          key={view}
          fallback={
            <Panel
              title={
                view === "quick" ? t("home.heroLinks") : sections.find(([k]) => k === view)![1]
              }
              add={<Bar width="100px" height={36} />}
            >
              <div className="grid gap-4 p-5" aria-busy="true">
                {[0, 1, 2].map((i) => (
                  <Bar key={i} width="100%" height={56} />
                ))}
              </div>
            </Panel>
          }
        >
          <Content result={result} view={view} />
        </Suspense>
      </RouteLoadingScope>
      <p className="text-xs text-neutral-500">{t("home.videoRule")}</p>
    </section>
  );
}
type HomeData = ReturnType<typeof readHomeContent>;
async function Count({ result, index }: { result: HomeData; index: number }) {
  const data = await result;
  return [data.ads, data.navs, data.hero, data.bricks, data.quickLinks][index].length;
}
async function Content({ result, view }: { result: HomeData; view: string }) {
  const t = await getAdminT();
  const bannerLabels: Record<BannerType, string> = {
    home_hero: t("home.hero"),
    home_hero_sub: t("home.promo"),
    home_banner: t("home.banner"),
    home_brick: t("home.floorAd"),
  };
  const data = await result;
  const products = data.productOptions.map((p) => ({
    value: String(p.id),
    label: p.name + (p.enabled ? "" : t("home.unpublished")),
  }));
  const choices = [
    ...data.productOptions.map((p) => ({
      value: "product:" + p.id,
      label: t("home.productPrefix") + p.name,
    })),
    ...data.categoryOptions.map((p) => ({
      value: "category:" + p.id,
      label: t("home.categoryPrefix") + p.name,
    })),
    ...data.labelOptions.map((p) => ({
      value: "label:" + p.id,
      label: t("home.tagPrefix") + p.name,
    })),
  ];
  const floors = [
    { value: "", label: t("home.noFloor") },
    ...data.bricks.map((b) => ({ value: String(b.id), label: b.name })),
  ];
  const bannerFields = (ad?: Banner): Field[] => [
    {
      name: "type",
      label: t("home.position"),
      type: "select",
      value: ad?.type ?? BannerType.HOME_HERO,
      options: Object.entries(bannerLabels).map(([value, label]) => ({ value, label })),
    },
    { name: "src", media: "image", label: t("home.imageUrl"), value: ad?.src, required: true },
    { name: "href", label: t("home.linkUrl"), value: ad?.href, required: true },
    {
      name: "target",
      label: t("home.target"),
      type: "select",
      value: ad?.target ?? TargetType.BLANK,
      options: [
        { value: TargetType.BLANK, label: t("home.newTab") },
        { value: TargetType.SELF, label: t("home.sameTab") },
      ],
    },
    {
      name: "associatedId",
      label: t("home.linkedFloor"),
      type: "select",
      value: String(ad?.associatedId ?? ""),
      options: floors,
    },
    { name: "sortNo", label: t("ops.sort.lower"), type: "number", value: ad?.sortNo ?? 0 },
    { name: "enabled", label: t("ops.visible.store"), type: "check", value: ad?.enabled ?? true },
  ];
  const quickFields = (row?: typeof layoutQuickLinks.$inferSelect): Field[] => [
    { name: "title", label: t("home.entryName"), value: row?.title, required: true },
    { name: "icon", label: t("home.icon"), value: row?.icon, media: "image", required: true },
    { name: "href", label: t("home.linkUrl"), value: row?.href, required: true },
    {
      name: "target",
      label: t("home.target"),
      type: "select",
      value: row?.target ?? TargetType.BLANK,
      options: [
        { value: TargetType.BLANK, label: t("home.newTab") },
        { value: TargetType.SELF, label: t("home.sameTab") },
      ],
    },
    { name: "sortNo", label: t("ops.sort"), type: "number", value: row?.sortNo ?? 0 },
    { name: "enabled", label: t("ops.visible.store"), type: "check", value: row?.enabled ?? true },
  ];
  return (
    <>
      {view === "quick" ? (
        <Panel
          title={t("home.heroLinks")}
          add={<ContentEdit label={t("home.addEntry")} kind="quickLink" fields={quickFields()} />}
        >
          {data.quickLinks.map((row) => (
            <div
              key={row.id}
              className="flex items-center justify-between gap-4 p-5 border-b border-neutral-100"
            >
              <div className="flex gap-3 items-center min-w-0">
                <ProductThumbnail src={row.icon} />
                <div className="min-w-0">
                  <p className="font-medium">{row.title}</p>
                  <p className="truncate text-xs text-neutral-500" title={row.href}>
                    {row.href}
                  </p>
                  <p className="text-xs text-neutral-500 mt-1">
                    {t("ops.sort")} {row.sortNo} ·{" "}
                    {row.enabled ? t("ops.enabled") : t("ops.disabled")}
                  </p>
                </div>
              </div>
              <ContentEdit kind="quickLink" id={row.id} fields={quickFields(row)} />
            </div>
          ))}
          {!data.quickLinks.length && (
            <p className="p-6 text-neutral-500 text-center">{t("home.noQuick")}</p>
          )}
          <p className="p-4 text-xs text-neutral-500">{t("home.quickRule")}</p>
        </Panel>
      ) : view === "navigation" ? (
        <Panel
          title={t("home.navigation")}
          add={
            <ContentEdit
              label={t("home.addNav")}
              kind="nav"
              fields={[
                { name: "name", label: t("home.navName"), required: true },
                { name: "href", label: t("home.direct") },
                {
                  name: "items",
                  label: t("ops.category.related"),
                  type: "items",
                  options: products,
                  limit: 6,
                },
              ]}
            />
          }
        >
          {data.navs.map((nav) => (
            <Row
              key={nav.id}
              heading={nav.name}
              meta={nav.href || t("home.productMenu")}
              detail={data.navItems
                .filter((i) => i.parentId === nav.id)
                .map(
                  (i) =>
                    products.find((p) => p.value === String(i.productId))?.label ??
                    "#" + i.productId,
                )
                .join("、")}
              edit={
                <ContentEdit
                  kind="nav"
                  id={nav.id}
                  fields={[
                    { name: "name", label: t("home.navName"), value: nav.name, required: true },
                    { name: "href", label: t("home.direct"), value: nav.href ?? "" },
                    {
                      name: "items",
                      label: t("ops.category.related"),
                      type: "items",
                      options: products,
                      limit: 6,
                      value: data.navItems
                        .filter((i) => i.parentId === nav.id)
                        .map((i) => String(i.productId)),
                    },
                  ]}
                />
              }
            />
          ))}
          <p className="p-4 text-xs text-neutral-500">{t("home.navRule")}</p>
        </Panel>
      ) : view === "categories" ? (
        <Panel
          title={t("home.heroCategories")}
          add={
            <ContentEdit
              kind="hero"
              label={t("home.addCategory")}
              fields={[
                { name: "name", label: t("home.entryName"), required: true },
                {
                  name: "items",
                  label: t("home.related"),
                  type: "items",
                  options: choices,
                  limit: 24,
                },
              ]}
            />
          }
        >
          {data.hero.map((category) => (
            <Row
              key={category.id}
              heading={category.name}
              meta={t("home.relatedCount", {
                n: data.heroItems.filter((i) => i.parentId === category.id).length,
              })}
              detail={data.heroItems
                .filter((i) => i.parentId === category.id)
                .map(
                  (i) =>
                    choices.find((c) => c.value === i.type + ":" + i.associatedId)?.label ??
                    "#" + i.associatedId,
                )
                .join("、")}
              edit={
                <ContentEdit
                  kind="hero"
                  id={category.id}
                  fields={[
                    {
                      name: "name",
                      label: t("home.entryName"),
                      value: category.name,
                      required: true,
                    },
                    {
                      name: "items",
                      label: t("home.related"),
                      type: "items",
                      options: choices,
                      limit: 24,
                      value: data.heroItems
                        .filter((i) => i.parentId === category.id)
                        .map((i) => i.type + ":" + i.associatedId),
                    },
                  ]}
                />
              }
            />
          ))}
          <p className="p-4 text-xs text-neutral-500">{t("home.categoryRule")}</p>
        </Panel>
      ) : view === "floors" ? (
        <Panel
          title={t("home.floors")}
          add={
            <ContentEdit
              kind="brick"
              label={t("home.addFloor")}
              fields={[{ name: "name", label: t("home.floorName"), required: true }]}
            />
          }
        >
          {data.bricks.map((brick) => (
            <article key={brick.id} className="border-t border-neutral-100 p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold">{brick.name}</h3>
                <div className="flex gap-2">
                  <ContentEdit
                    kind="brick"
                    id={brick.id}
                    label={t("home.rename")}
                    fields={[
                      {
                        name: "name",
                        label: t("home.floorName"),
                        value: brick.name,
                        required: true,
                      },
                    ]}
                  />
                  <ContentEdit
                    kind="tab"
                    parentId={brick.id}
                    label={t("home.addTab")}
                    fields={[
                      { name: "name", label: t("home.tabTitle"), required: true },
                      { name: "keyword", label: t("home.keyword") },
                      {
                        name: "items",
                        label: t("ops.category.related"),
                        type: "items",
                        options: products,
                        limit: 8,
                      },
                    ]}
                  />
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {data.tabs
                  .filter((tab) => tab.parentId === brick.id)
                  .map((tab) => (
                    <div key={tab.id} className="rounded-lg border border-neutral-200 p-3">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold">{tab.name}</p>
                        <ContentEdit
                          kind="tab"
                          id={tab.id}
                          parentId={brick.id}
                          fields={[
                            {
                              name: "name",
                              label: t("home.tabTitle"),
                              value: tab.name,
                              required: true,
                            },
                            { name: "keyword", label: t("home.keyword"), value: tab.keyword ?? "" },
                            {
                              name: "items",
                              label: t("ops.category.related"),
                              type: "items",
                              options: products,
                              limit: 8,
                              value: data.tabItems
                                .filter((i) => i.parentId === tab.id)
                                .map((i) => String(i.productId)),
                            },
                          ]}
                        />
                      </div>
                      <p className="mt-2 text-xs leading-5 text-neutral-500">
                        {data.tabItems
                          .filter((i) => i.parentId === tab.id)
                          .map(
                            (i) =>
                              products.find((p) => p.value === String(i.productId))?.label ??
                              "#" + i.productId,
                          )
                          .join("、") || t("home.noProducts")}
                      </p>
                    </div>
                  ))}
              </div>
              {!data.tabs.some((tab) => tab.parentId === brick.id) && (
                <p className="mt-3 text-sm text-neutral-500">{t("home.noTabs")}</p>
              )}
            </article>
          ))}
          <p className="p-4 text-xs text-neutral-500">{t("home.floorRule")}</p>
        </Panel>
      ) : (
        <Panel
          title={t("home.ads")}
          add={<ContentEdit label={t("home.addAd")} kind="banner" fields={bannerFields()} />}
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-center text-sm">
              <thead className="bg-neutral-50 text-xs text-neutral-600">
                <tr>
                  <th className="p-4 text-start">{t("home.assetLink")}</th>
                  <th>{t("home.position")}</th>
                  <th>{t("ops.sort")}</th>
                  <th>{t("common.status")}</th>
                  <th>{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {data.ads.map((ad) => (
                  <tr key={ad.id} className="border-t border-neutral-100 hover:bg-neutral-50">
                    <td className="max-w-64 p-4 text-start">
                      <div className="flex items-center gap-3">
                        <ProductThumbnail src={ad.src} />
                        <div className="min-w-0">
                          <p className="font-semibold">{t("home.adId", { id: ad.id })}</p>
                          <p className="truncate text-xs text-neutral-500" title={ad.href}>
                            {ad.href}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td>
                      {bannerLabels[ad.type]}
                      {ad.associatedId && (
                        <p className="text-xs text-neutral-500">
                          {data.bricks.find((b) => b.id === ad.associatedId)?.name}
                        </p>
                      )}
                    </td>
                    <td>{ad.sortNo}</td>
                    <td>
                      <span
                        className={
                          "rounded-full px-2 py-1 text-xs " +
                          (ad.enabled
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-neutral-100 text-neutral-500")
                        }
                      >
                        {ad.enabled ? t("ops.enabled") : t("ops.disabled")}
                      </span>
                    </td>
                    <td>
                      <ContentEdit kind="banner" id={ad.id} fields={bannerFields(ad)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </>
  );
}
function Panel({
  title,
  add,
  children,
}: {
  title: string;
  add: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-neutral-200 p-5">
        <h2 className="font-semibold">{title}</h2>
        {add}
      </div>
      {children}
    </section>
  );
}
function Row({
  heading,
  meta,
  detail,
  edit,
}: {
  heading: string;
  meta: string;
  detail: string;
  edit: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-4 border-b border-neutral-100 p-5 last:border-none">
      <div className="min-w-0 flex-1">
        <h3 className="font-medium">{heading}</h3>
        <p className="mt-1 break-all text-xs text-neutral-500">{meta}</p>
        {detail && <p className="mt-2 text-sm text-neutral-600">{detail}</p>}
      </div>
      {edit}
    </div>
  );
}
