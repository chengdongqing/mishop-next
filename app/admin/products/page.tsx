import PublicationButton from "../publication-button";
import {
  catalogFilters,
  readCatalog,
  type CatalogFilter,
  type CatalogSort,
  type CatalogDirection,
} from "@/modules/admin/catalog";
import Link from "next/link";
import CatalogPagination from "./pagination";
import CatalogSearchForm from "./search-form";
import { ButtonLink } from "@/components/ui/button";
import Decimal from "decimal.js";
import ProductThumbnail from "./thumbnail";
import { catalogUrl, type CatalogView } from "./query";
import { notFound } from "next/navigation";
import { ArrowsUpDownIcon, ArrowUpIcon, ArrowDownIcon } from "@heroicons/react/24/outline";

export const metadata = { title: "商品管理 · 商城管理", robots: { index: false, follow: false } };
const labels: Record<CatalogFilter, string> = {
  all: "全部商品",
  published: "已上架",
  unpublished: "已下架",
  missing: "缺规格",
  "out-of-stock": "缺货",
  available: "可售商品",
};
export default async function ProductListPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string | string[];
    filter?: string | string[];
    q?: string | string[];
    category?: string | string[];
    sort?: string | string[];
    dir?: string | string[];
  }>;
}) {
  const {
    page = "1",
    filter: requestedFilter,
    q,
    category: rawCategory,
    sort: rawSort,
    dir: rawDir,
  } = await searchParams;
  if (typeof page !== "string" || !/^[1-9]\d{0,7}$/.test(page)) notFound();
  const current = Number(page);
  const filter =
    typeof requestedFilter === "string" && catalogFilters.some((f) => f === requestedFilter)
      ? (requestedFilter as CatalogFilter)
      : "all";
  const query = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const category =
    typeof rawCategory === "string" &&
    /^[1-9]\d*$/.test(rawCategory) &&
    Number.isSafeInteger(Number(rawCategory))
      ? Number(rawCategory)
      : undefined;
  const sort: CatalogSort =
    rawSort === "price" || rawSort === "sales" || rawSort === "stock" ? rawSort : "newest";
  const direction: CatalogDirection = rawDir === "asc" ? "asc" : "desc";
  const view: CatalogView = { filter, query, category, sort, direction };
  const { items, total, pageSize, canPublish, categories, canImport, canCreate } =
    await readCatalog(current, false, catalogUrl(current, view), view);
  return (
    <section className="min-w-0 space-y-5">
      <div className="flex items-end justify-between gap-5 rounded-2xl border border-orange-100 bg-gradient-to-br from-white via-white to-orange-50 p-6">
        <div>
          <p className="mb-2 text-xs font-semibold tracking-wider text-[var(--action-text)]">
            商品中心 / 商品目录
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">商品管理</h1>
          <p className="mt-2 text-sm text-neutral-600">维护商品资料、规格、库存与上下架状态。</p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {canImport && (
            <ButtonLink href="/admin/products/import" outlined className="w-auto rounded-lg px-4">
              导入小米官网商品
            </ButtonLink>
          )}
          {canCreate && (
            <ButtonLink href="/admin/products/new" className="w-auto rounded-lg px-5">
              新增商品
            </ButtonLink>
          )}
        </div>
      </div>
      <section className="rounded-xl border border-neutral-200 bg-white shadow-sm">
        <div className="border-b border-neutral-200 px-5 pt-5">
          <CatalogSearchForm
            filter={filter}
            query={query}
            category={category}
            categories={categories}
            sort={sort}
            direction={direction}
          />
          <nav className="mt-4 flex flex-wrap gap-1" aria-label="商品筛选">
            {catalogFilters.map((f) => (
              <Link
                key={f}
                href={catalogUrl(1, { ...view, filter: f })}
                scroll={false}
                aria-current={filter === f ? "page" : undefined}
                className={
                  "rounded-t-lg px-3 py-3 text-sm font-medium " +
                  (filter === f
                    ? "border-b-2 border-[#ff6700] bg-orange-50 text-[#ae4200]"
                    : "text-neutral-600 hover:bg-neutral-50")
                }
              >
                {labels[f]}
              </Link>
            ))}
          </nav>
        </div>
        <p className="sr-only" role="status">
          {labels[filter]}，共 {total} 件商品
        </p>
        <div className="overflow-x-auto border-b border-neutral-200">
          <table className="w-full min-w-[960px] table-fixed text-center tabular-nums">
            <colgroup>
              <col style={{ width: "25%" }} />
              <col style={{ width: "9%" }} />
              <col style={{ width: "14%" }} />
              <col style={{ width: "9%" }} />
              <col style={{ width: "10%" }} />
              <col style={{ width: "12%" }} />
              <col style={{ width: "9%" }} />
              <col style={{ width: "12%" }} />
            </colgroup>
            <caption className="sr-only">商品管理，第 {current} 页</caption>
            <thead className="bg-neutral-50 text-xs text-neutral-600">
              <tr>
                <th scope="col" className="px-3 py-4 text-left font-semibold">
                  商品信息
                </th>
                <th scope="col" className="px-2 py-4 font-semibold">
                  分类
                </th>
                <SortHeader label="起售价 / 优惠" field="price" view={view} />
                <th scope="col" className="px-2 py-4 font-semibold">
                  成本价
                </th>
                <SortHeader label="销量" field="sales" view={view} />
                <SortHeader label="库存 · SKU" field="stock" view={view} />
                <th scope="col" className="px-2 py-4 font-semibold">
                  状态
                </th>
                <th scope="col" className="px-2 py-4 font-semibold">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const discount =
                  item.originalPrice && item.minPrice
                    ? Decimal.max(0, new Decimal(item.originalPrice).minus(item.minPrice))
                    : null;
                return (
                  <tr
                    key={item.id}
                    className="border-t border-neutral-100 align-middle hover:bg-neutral-50"
                  >
                    <th
                      scope="row"
                      aria-label={item.name}
                      className="min-w-[210px] max-w-[250px] px-3 py-4 text-left font-normal"
                    >
                      <div className="flex items-center gap-3">
                        <ProductThumbnail key={item.pictureUrl} src={item.pictureUrl} />
                        <div className="min-w-0">
                          <Link
                            href={"/admin/products/" + item.id}
                            className="line-clamp-2 wrap-anywhere font-semibold text-neutral-900 hover:text-primary"
                            title={item.name}
                          >
                            {item.name}
                          </Link>
                          <p className="mt-1 text-[11px] text-neutral-500"># {item.id}</p>
                          {!!item.placements.length && (
                            <p
                              className="mt-1 line-clamp-1 text-[10px] text-neutral-500"
                              title={item.placements.join("、")}
                            >
                              {item.placements.join("、")}
                            </p>
                          )}
                        </div>
                      </div>
                    </th>
                    <td className="max-w-24 px-2 py-4 text-xs text-neutral-600">
                      {item.categoryName ?? "未归类"}
                    </td>
                    <td className="whitespace-nowrap px-2 py-4">
                      <p className="text-sm font-semibold text-neutral-900">
                        {item.minPrice == null ? "—" : "¥" + new Decimal(item.minPrice).toFixed(2)}
                      </p>
                      {item.variants === 0 && (
                        <p className="mt-1 text-[10px] text-neutral-500">展示价 · 未配规格</p>
                      )}
                      {discount?.gt(0) && (
                        <>
                          <p className="mt-1 text-xs text-neutral-400 line-through">
                            ¥{new Decimal(item.originalPrice!).toFixed(2)}
                          </p>
                          <span className="mt-1 inline-block rounded bg-orange-50 px-1.5 py-0.5 text-[10px] font-medium text-orange-800">
                            省 ¥{discount.toFixed(2)}
                          </span>
                        </>
                      )}
                    </td>
                    <td
                      className="whitespace-nowrap px-2 py-4 text-[11px] text-neutral-500"
                      title="起售价对应 SKU 的成本价，未维护时不估算"
                    >
                      {item.costPrice == null ? (
                        "未维护"
                      ) : (
                        <span className="text-sm font-medium text-neutral-900">
                          ¥{new Decimal(item.costPrice).toFixed(2)}
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-4">
                      <p className="font-semibold tabular-nums">{item.sales}</p>
                      <p className="mt-1 text-[10px] text-neutral-500">有效付款件数</p>
                    </td>
                    <td className="whitespace-nowrap px-2 py-4">
                      {item.stock === null ? (
                        <span className="rounded bg-orange-50 px-2 py-1 text-xs font-medium text-orange-800">
                          未配置
                        </span>
                      ) : (
                        <p
                          className={
                            "font-semibold " +
                            (Number(item.stock) === 0 ? "text-amber-800" : "text-neutral-900")
                          }
                        >
                          {item.stock} 件
                        </p>
                      )}
                      <p className="mt-1 text-[10px] text-neutral-500">
                        {item.variants} 个 SKU
                        {item.stock !== null && Number(item.stock) === 0 ? " · 缺货" : ""}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-2 py-4">
                      <span
                        className={
                          "rounded-full px-2 py-1 text-xs font-medium " +
                          (item.enabled
                            ? "bg-emerald-50 text-emerald-800"
                            : "bg-neutral-100 text-neutral-700")
                        }
                      >
                        {item.enabled ? "已上架" : "已下架"}
                      </span>
                    </td>
                    <td className="px-2 py-4">
                      <div className="flex flex-col items-center gap-1.5">
                        <ButtonLink
                          href={"/admin/products/" + item.id}
                          outlined
                          size="small"
                          className="w-[76px] rounded-md px-1"
                        >
                          资料与规格
                        </ButtonLink>
                        {item.enabled && (
                          <ButtonLink
                            href={"/products/" + item.id + "/buy"}
                            target="_blank"
                            rel="noopener noreferrer"
                            outlined
                            gray
                            size="small"
                            className="w-[76px] rounded-md px-1"
                          >
                            前台预览
                          </ButtonLink>
                        )}
                        {canPublish &&
                          (item.enabled ? (
                            <PublicationButton id={item.id} name={item.name} enabled compact />
                          ) : (
                            <ButtonLink
                              href={"/admin/products/" + item.id}
                              size="small"
                              className="w-[76px] rounded-md px-1"
                            >
                              核对并上架
                            </ButtonLink>
                          ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!items.length && (
                <tr>
                  <td colSpan={8} className="p-14 text-center">
                    <p role="status" className="font-medium text-neutral-700">
                      未找到符合条件的商品
                    </p>
                    <p className="mt-2 text-sm text-neutral-500">试试其他关键词或调整商品筛选。</p>
                    <Link
                      href="/admin/products"
                      className="mt-4 inline-block text-sm font-medium text-[var(--action-text)] hover:underline"
                    >
                      查看全部商品 →
                    </Link>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <span className="text-xs text-neutral-500">每页 {pageSize} 件</span>
          <CatalogPagination current={current} total={total} pageSize={pageSize} view={view} />
        </div>
      </section>
    </section>
  );
}

function SortHeader({
  label,
  field,
  view,
}: {
  label: string;
  field: Exclude<CatalogSort, "newest">;
  view: CatalogView;
}) {
  const active = view.sort === field;
  const next: CatalogDirection = active && view.direction === "desc" ? "asc" : "desc";
  const Icon = active ? (view.direction === "asc" ? ArrowUpIcon : ArrowDownIcon) : ArrowsUpDownIcon;
  return (
    <th
      scope="col"
      aria-sort={active ? (view.direction === "asc" ? "ascending" : "descending") : "none"}
      className="whitespace-nowrap px-2 py-4 font-semibold"
    >
      <Link
        href={catalogUrl(1, { ...view, sort: field, direction: next })}
        scroll={false}
        className={
          "inline-flex items-center gap-1 rounded hover:text-primary " +
          (active ? "text-[var(--action-text)]" : "")
        }
        aria-label={label + "，" + (next === "asc" ? "升序排列" : "降序排列")}
      >
        {label}
        <span className="inline-grid size-4 shrink-0 place-items-center">
          <Icon className="size-3.5" aria-hidden="true" />
        </span>
      </Link>
    </th>
  );
}
