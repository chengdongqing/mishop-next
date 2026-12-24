import Link from "next/link";
import { readHomeContent } from "@/modules/admin/content";
import { BannerType, TargetType } from "@/enums/banner";
import type { banners, layoutQuickLinks } from "@/lib/schema";
import { first, type Query } from "@/lib/query";
import ContentEdit, { type Field } from "./content-edit";
import ProductThumbnail from "../products/thumbnail";

export const metadata = { title: "首页管理 · 商城管理", robots: { index: false, follow: false } };
const bannerLabels: Record<BannerType, string> = {
  home_hero: "首屏轮播",
  home_hero_sub: "促销卡片",
  home_banner: "横幅广告",
  home_brick: "楼层广告",
};
const sections = [
  ["banners", "轮播与广告"],
  ["navigation", "顶部导航"],
  ["categories", "首屏分类"],
  ["floors", "商品楼层"],
  ["quick", "快捷入口"],
] as const;
type Banner = typeof banners.$inferSelect;
export default async function HomeManager({ searchParams }: { searchParams: Promise<Query> }) {
  const view = first((await searchParams).view) ?? "banners";
  const data = await readHomeContent();
  const products = data.productOptions.map((p) => ({
    value: String(p.id),
    label: p.name + (p.enabled ? "" : "（已下架）"),
  }));
  const choices = [
    ...data.productOptions.map((p) => ({ value: "product:" + p.id, label: "商品 · " + p.name })),
    ...data.categoryOptions.map((p) => ({ value: "category:" + p.id, label: "分类 · " + p.name })),
    ...data.labelOptions.map((p) => ({ value: "label:" + p.id, label: "标签 · " + p.name })),
  ];
  const floors = [
    { value: "", label: "不关联楼层" },
    ...data.bricks.map((b) => ({ value: String(b.id), label: b.name })),
  ];
  const bannerFields = (ad?: Banner): Field[] => [
    {
      name: "type",
      label: "展示位置",
      type: "select",
      value: ad?.type ?? BannerType.HOME_HERO,
      options: Object.entries(bannerLabels).map(([value, label]) => ({ value, label })),
    },
    { name: "src", media: "image", label: "图片地址", value: ad?.src, required: true },
    { name: "href", label: "跳转地址", value: ad?.href, required: true },
    {
      name: "target",
      label: "打开方式",
      type: "select",
      value: ad?.target ?? TargetType.BLANK,
      options: [
        { value: TargetType.BLANK, label: "新标签页" },
        { value: TargetType.SELF, label: "当前页面" },
      ],
    },
    {
      name: "associatedId",
      label: "楼层广告的关联楼层",
      type: "select",
      value: String(ad?.associatedId ?? ""),
      options: floors,
    },
    { name: "sortNo", label: "排序（数字越小越靠前）", type: "number", value: ad?.sortNo ?? 0 },
    { name: "enabled", label: "前台展示", type: "check", value: ad?.enabled ?? true },
  ];
  const quickFields = (row?: typeof layoutQuickLinks.$inferSelect): Field[] => [
    { name: "title", label: "入口名称", value: row?.title, required: true },
    { name: "icon", label: "图标素材", value: row?.icon, media: "image", required: true },
    { name: "href", label: "跳转地址", value: row?.href, required: true },
    {
      name: "target",
      label: "打开方式",
      type: "select",
      value: row?.target ?? TargetType.BLANK,
      options: [
        { value: TargetType.BLANK, label: "新标签页" },
        { value: TargetType.SELF, label: "当前页面" },
      ],
    },
    { name: "sortNo", label: "排序", type: "number", value: row?.sortNo ?? 0 },
    { name: "enabled", label: "前台展示", type: "check", value: row?.enabled ?? true },
  ];
  return (
    <section className="space-y-5 min-w-0">
      <header className="rounded-2xl border border-orange-100 bg-gradient-to-br from-white via-white to-orange-50 p-6">
        <div className="flex justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold tracking-wider text-[var(--action-text)]">
              内容运营 / 首页管理
            </p>
            <h1 className="text-3xl font-semibold">首页管理</h1>
            <p className="mt-2 text-sm text-neutral-600">
              维护商城真实首页展示内容，保存后同步到前台。
            </p>
          </div>
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="self-center rounded-lg border border-neutral-200 bg-white px-4 py-2 text-sm hover:bg-neutral-50"
          >
            预览商城 ↗
          </Link>
        </div>
      </header>
      <div className="grid grid-cols-5 gap-3">
        {sections.map(([key, label], i) => (
          <Link
            key={key}
            aria-current={view === key ? "page" : undefined}
            href={key === "banners" ? "/admin/home" : "/admin/home?view=" + key}
            scroll={false}
            className={
              "rounded-xl border bg-white p-4 shadow-sm " +
              (view === key ? "border-orange-400" : "border-neutral-200 hover:border-orange-300")
            }
          >
            <p className="text-xs text-neutral-500">{label}</p>
            <p className="mt-2 text-2xl font-semibold">
              {
                [
                  data.ads.length,
                  data.navs.length,
                  data.hero.length,
                  data.bricks.length,
                  data.quickLinks.length,
                ][i]
              }
            </p>
          </Link>
        ))}
      </div>
      {view === "quick" ? (
        <Panel
          title="首屏快捷入口"
          add={<ContentEdit label="新增入口" kind="quickLink" fields={quickFields()} />}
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
                    排序 {row.sortNo} · {row.enabled ? "已启用" : "已停用"}
                  </p>
                </div>
              </div>
              <ContentEdit kind="quickLink" id={row.id} fields={quickFields(row)} />
            </div>
          ))}
          {!data.quickLinks.length && (
            <p className="p-6 text-neutral-500 text-center">暂无快捷入口</p>
          )}
          <p className="p-4 text-xs text-neutral-500">
            前台显示排序靠前的六个已启用入口，停用后不再展示。
          </p>
        </Panel>
      ) : view === "navigation" ? (
        <Panel
          title="顶部导航"
          add={
            <ContentEdit
              label="新增导航"
              kind="nav"
              fields={[
                { name: "name", label: "导航名称", required: true },
                { name: "href", label: "直接链接（留空展示商品）" },
                { name: "items", label: "关联商品", type: "items", options: products, limit: 6 },
              ]}
            />
          }
        >
          {data.navs.map((nav) => (
            <Row
              key={nav.id}
              heading={nav.name}
              meta={nav.href || "商品下拉菜单"}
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
                    { name: "name", label: "导航名称", value: nav.name, required: true },
                    { name: "href", label: "直接链接（留空展示商品）", value: nav.href ?? "" },
                    {
                      name: "items",
                      label: "关联商品",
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
          <p className="p-4 text-xs text-neutral-500">
            前台显示前 9 个导航；商品下拉最多显示 6 件已上架商品。
          </p>
        </Panel>
      ) : view === "categories" ? (
        <Panel
          title="首屏分类"
          add={
            <ContentEdit
              kind="hero"
              label="新增分类入口"
              fields={[
                { name: "name", label: "入口名称", required: true },
                {
                  name: "items",
                  label: "关联商品、分类或标签",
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
              meta={data.heroItems.filter((i) => i.parentId === category.id).length + " 项关联内容"}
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
                    { name: "name", label: "入口名称", value: category.name, required: true },
                    {
                      name: "items",
                      label: "关联商品、分类或标签",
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
          <p className="p-4 text-xs text-neutral-500">
            首页最多展示前 10 个分类入口，每个入口最多 24 项。
          </p>
        </Panel>
      ) : view === "floors" ? (
        <Panel
          title="商品楼层"
          add={
            <ContentEdit
              kind="brick"
              label="新增楼层"
              fields={[{ name: "name", label: "楼层名称", required: true }]}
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
                    label="修改名称"
                    fields={[
                      { name: "name", label: "楼层名称", value: brick.name, required: true },
                    ]}
                  />
                  <ContentEdit
                    kind="tab"
                    parentId={brick.id}
                    label="新增标签页"
                    fields={[
                      { name: "name", label: "标签页标题", required: true },
                      { name: "keyword", label: "查看更多搜索词" },
                      {
                        name: "items",
                        label: "关联商品",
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
                            { name: "name", label: "标签页标题", value: tab.name, required: true },
                            { name: "keyword", label: "查看更多搜索词", value: tab.keyword ?? "" },
                            {
                              name: "items",
                              label: "关联商品",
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
                          .join("、") || "尚未关联商品"}
                      </p>
                    </div>
                  ))}
              </div>
              {!data.tabs.some((tab) => tab.parentId === brick.id) && (
                <p className="mt-3 text-sm text-neutral-500">暂无标签页</p>
              )}
            </article>
          ))}
          <p className="p-4 text-xs text-neutral-500">
            首页每个楼层最多 4 个标签页、每个标签页最多 8 件已上架商品。
          </p>
        </Panel>
      ) : (
        <Panel
          title="轮播与广告"
          add={<ContentEdit label="新增广告" kind="banner" fields={bannerFields()} />}
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-center text-sm">
              <thead className="bg-neutral-50 text-xs text-neutral-600">
                <tr>
                  <th className="p-4 text-left">素材 / 跳转</th>
                  <th>展示位置</th>
                  <th>排序</th>
                  <th>状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {data.ads.map((ad) => (
                  <tr key={ad.id} className="border-t border-neutral-100 hover:bg-neutral-50">
                    <td className="max-w-64 p-4 text-left">
                      <div className="flex items-center gap-3">
                        <ProductThumbnail src={ad.src} />
                        <div className="min-w-0">
                          <p className="font-semibold">广告 #{ad.id}</p>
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
                        {ad.enabled ? "已启用" : "已停用"}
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
      <p className="text-xs text-neutral-500">
        首页视频通过独立的视频管理配置；所有快捷入口可在此配置。
      </p>
    </section>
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
