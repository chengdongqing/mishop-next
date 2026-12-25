type AdminT = Awaited<ReturnType<typeof getAdminT>>;
import { getAdminT } from "@/i18n/admin/server";
import PublicationButton from "../publication-button";
import AdminCollectionView from "@/components/admin/collection-view";
import styles from "@/components/admin/collection-view.module.css";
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

export async function generateMetadata() {
  const t = await getAdminT();
  return { title: t("catalog.productsTitle"), robots: { index: false, follow: false } };
}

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
  const t = await getAdminT();
  const labels: Record<CatalogFilter, string> = {
    all: t("catalog.allProducts"),
    published: t("catalog.published"),
    unpublished: t("catalog.unpublished"),
    missing: t("catalog.missing"),
    "out-of-stock": t("catalog.outOfStock"),
    available: t("catalog.available"),
  };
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
      <div className="flex items-end justify-between gap-5 rounded-2xl border admin-page-hero admin-page-hero-soft p-6">
        <div>
          <p className="mb-2 text-xs font-semibold tracking-wider text-[var(--action-text)]">
            {t("catalog.productCenter")}
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">{t("nav.products")}</h1>
          <p className="mt-2 text-sm text-neutral-600">{t("catalog.productDesc")}</p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {canImport && (
            <ButtonLink href="/admin/products/import" outlined className="w-auto rounded-lg px-4">
              {t("catalog.importProduct")}
            </ButtonLink>
          )}
          {canCreate && (
            <ButtonLink href="/admin/products/new" className="w-auto rounded-lg px-5">
              {t("catalog.newProduct")}
            </ButtonLink>
          )}
        </div>
      </div>
      <section className="rounded-xl border border-neutral-200 bg-white shadow-sm">
        <AdminCollectionView
          collection="products"
          search={
            <CatalogSearchForm
              filter={filter}
              query={query}
              category={category}
              categories={categories}
              sort={sort}
              direction={direction}
            />
          }
          filters={
            <nav className="mt-4 flex flex-wrap gap-1" aria-label={t("catalog.productFilter")}>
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
          }
          list={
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
                <caption className="sr-only">{t("catalog.productPage", { n: current })}</caption>
                <thead className="bg-neutral-50 text-xs text-neutral-600">
                  <tr>
                    <th scope="col" className="px-3 py-4 text-start font-semibold">
                      {t("catalog.productInfo")}
                    </th>
                    <th scope="col" className="px-2 py-4 font-semibold">
                      {t("catalog.category")}
                    </th>
                    <SortHeader
                      t={t}
                      label={t("catalog.priceDiscount")}
                      field="price"
                      view={view}
                    />
                    <th scope="col" className="px-2 py-4 font-semibold">
                      {t("catalog.costPrice")}
                    </th>
                    <SortHeader t={t} label={t("catalog.sales")} field="sales" view={view} />
                    <SortHeader t={t} label={t("catalog.stockSku")} field="stock" view={view} />
                    <th scope="col" className="px-2 py-4 font-semibold">
                      {t("common.status")}
                    </th>
                    <th scope="col" className="px-2 py-4 font-semibold">
                      {t("common.actions")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    return (
                      <tr
                        key={item.id}
                        className="border-t border-neutral-100 align-middle hover:bg-neutral-50"
                      >
                        <th
                          scope="row"
                          aria-label={item.name}
                          className="min-w-[210px] max-w-[250px] px-3 py-4 text-start font-normal"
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
                          {item.categoryName ?? t("catalog.uncategorized")}
                        </td>
                        <td className="whitespace-nowrap px-2 py-4">
                          <ProductPrice t={t} item={item} />
                        </td>
                        <td
                          className="whitespace-nowrap px-2 py-4 text-[11px] text-neutral-500"
                          title={t("catalog.costNote")}
                        >
                          {item.costPrice == null ? (
                            t("catalog.notMaintained")
                          ) : (
                            <span className="text-sm font-medium text-neutral-900">
                              ¥{new Decimal(item.costPrice).toFixed(2)}
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-4">
                          <p className="font-semibold tabular-nums">{item.sales}</p>
                          <p className="mt-1 text-[10px] text-neutral-500">
                            {t("catalog.paidUnits")}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-2 py-4">
                          <ProductStock t={t} item={item} />
                        </td>
                        <td className="whitespace-nowrap px-2 py-4">
                          <ProductStatus t={t} item={item} />
                        </td>
                        <td className="px-2 py-4">
                          <ProductActions t={t} item={item} canPublish={canPublish} />
                        </td>
                      </tr>
                    );
                  })}
                  {!items.length && (
                    <tr>
                      <td colSpan={8} className="p-14 text-center">
                        <p role="status" className="font-medium text-neutral-700">
                          {t("catalog.noProducts")}
                        </p>
                        <p className="mt-2 text-sm text-neutral-500">{t("catalog.changeSearch")}</p>
                        <Link
                          href="/admin/products"
                          className="mt-4 inline-block text-sm font-medium text-[var(--action-text)] hover:underline"
                        >
                          {t("catalog.allProductsLink")}
                        </Link>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          }
          grid={<ProductGrid t={t} items={items} canPublish={canPublish} view={view} />}
        />
        <p className="sr-only" role="status">
          {t("catalog.resultProducts", { label: labels[filter], n: total })}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <span className="text-xs text-neutral-500">{t("catalog.pageSize", { n: pageSize })}</span>
          <CatalogPagination current={current} total={total} pageSize={pageSize} view={view} />
        </div>
      </section>
    </section>
  );
}

type CatalogItem = Awaited<ReturnType<typeof readCatalog>>["items"][number];
function ProductPrice({ t, item }: { t: AdminT; item: CatalogItem }) {
  const discount =
    item.originalPrice && item.minPrice
      ? Decimal.max(0, new Decimal(item.originalPrice).minus(item.minPrice))
      : null;
  return (
    <>
      <p className="text-sm font-semibold text-neutral-900">
        {item.minPrice == null ? "—" : "¥" + new Decimal(item.minPrice).toFixed(2)}
      </p>
      {item.variants === 0 && (
        <p className="mt-1 text-[10px] text-neutral-500">{t("catalog.displayPrice")}</p>
      )}
      {discount?.gt(0) && (
        <>
          <p className="mt-1 text-xs text-neutral-400 line-through">
            ¥{new Decimal(item.originalPrice!).toFixed(2)}
          </p>
          <span className="mt-1 inline-block rounded bg-orange-50 px-1.5 py-0.5 text-[10px] font-medium text-orange-800">
            {t("catalog.saveAmount", { n: discount.toFixed(2) })}
          </span>
        </>
      )}
    </>
  );
}
function ProductStock({ t, item }: { t: AdminT; item: CatalogItem }) {
  return (
    <>
      {item.stock === null ? (
        <span className="rounded bg-orange-50 px-2 py-1 text-xs font-medium text-orange-800">
          {t("catalog.unconfigured")}
        </span>
      ) : (
        <p
          className={
            "font-semibold " + (Number(item.stock) === 0 ? "text-amber-800" : "text-neutral-900")
          }
        >
          {t("catalog.units", { n: item.stock })}
        </p>
      )}
      <p className="mt-1 text-[10px] text-neutral-500">
        {t("catalog.skuCount", { n: item.variants })}
        {item.stock !== null && Number(item.stock) === 0 ? t("catalog.stockOutSuffix") : ""}
      </p>
    </>
  );
}
function ProductStatus({ t, item }: { t: AdminT; item: CatalogItem }) {
  return (
    <span
      className={
        "rounded-full px-2 py-1 text-xs font-medium " +
        (item.enabled ? "bg-emerald-50 text-emerald-800" : "bg-neutral-100 text-neutral-700")
      }
    >
      {item.enabled ? t("catalog.published") : t("catalog.unpublished")}
    </span>
  );
}
function ProductActions({
  t,
  item,
  canPublish,
  grid = false,
}: {
  t: AdminT;
  item: CatalogItem;
  canPublish: boolean;
  grid?: boolean;
}) {
  return (
    <div
      className={
        grid
          ? "flex flex-wrap items-center justify-center gap-1.5"
          : "flex flex-col items-center gap-1.5"
      }
    >
      <ButtonLink
        href={"/admin/products/" + item.id}
        outlined
        size="small"
        className="w-[76px] rounded-md px-1"
      >
        {t("catalog.productDetail")}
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
          {t("catalog.storePreview")}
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
            {t("catalog.reviewPublish")}
          </ButtonLink>
        ))}
    </div>
  );
}
function ProductGrid({
  t,
  items,
  canPublish,
  view,
}: {
  t: AdminT;
  items: CatalogItem[];
  canPublish: boolean;
  view: CatalogView;
}) {
  return (
    <div className="border-b border-neutral-200">
      <div className="flex flex-wrap items-center gap-4 border-b border-neutral-200 px-5 py-3 text-xs text-neutral-600">
        <span>{t("catalog.sort")}</span>
        <Link
          href={catalogUrl(1, { ...view, sort: "newest", direction: "desc" })}
          scroll={false}
          className={
            view.sort === "newest"
              ? "font-semibold text-[var(--action-text)]"
              : "hover:text-primary"
          }
        >
          {t("catalog.newest")}
        </Link>
        <SortLink t={t} label={t("catalog.price")} field="price" view={view} />
        <SortLink t={t} label={t("catalog.sales")} field="sales" view={view} />
        <SortLink t={t} label={t("catalog.stock")} field="stock" view={view} />
      </div>
      {items.length ? (
        <div className={styles.grid} aria-label={t("catalog.gridProducts")}>
          {items.map((item) => (
            <article className={styles.card} key={item.id} aria-label={item.name}>
              <Link
                href={"/admin/products/" + item.id}
                className={styles.card_image}
                aria-label={t("catalog.viewProduct", { name: item.name })}
              >
                <ProductThumbnail src={item.pictureUrl} large />
              </Link>
              <div className={styles.card_body}>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
                  <span>
                    {item.categoryName ?? t("catalog.uncategorized")} · #{item.id}
                  </span>
                  <ProductStatus t={t} item={item} />
                </div>
                <Link
                  href={"/admin/products/" + item.id}
                  title={item.name}
                  className="my-2 block line-clamp-2 wrap-anywhere text-[15px] font-semibold text-neutral-900 hover:text-primary"
                >
                  {item.name}
                </Link>
                {!!item.placements.length && (
                  <p
                    className="mb-2 line-clamp-1 text-xs text-neutral-500"
                    title={item.placements.join("、")}
                  >
                    {item.placements.join("、")}
                  </p>
                )}
                <ProductPrice t={t} item={item} />
                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-neutral-200 pt-2 text-xs">
                  <div>
                    <p className="mb-1 text-neutral-500">{t("catalog.skuStock")}</p>
                    <ProductStock t={t} item={item} />
                  </div>
                  <div>
                    <p className="mb-1 text-neutral-500">{t("catalog.sales")}</p>
                    <p className="font-semibold tabular-nums">
                      {t("catalog.units", { n: item.sales })}
                    </p>
                    <p className="mt-1 text-[10px] text-neutral-500">
                      {t("catalog.cost")}{" "}
                      {item.costPrice == null
                        ? t("catalog.notMaintained")
                        : "¥" + new Decimal(item.costPrice).toFixed(2)}
                    </p>
                  </div>
                </div>
              </div>
              <div className={styles.card_actions}>
                <ProductActions t={t} item={item} canPublish={canPublish} grid />
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="p-14 text-center">
          <p role="status" className="font-medium text-neutral-700">
            {t("catalog.noProducts")}
          </p>
          <p className="mt-2 text-sm text-neutral-500">{t("catalog.changeSearch")}</p>
          <Link
            href="/admin/products"
            className="mt-4 inline-block text-sm font-medium text-[var(--action-text)] hover:underline"
          >
            {t("catalog.allProductsLink")}
          </Link>
        </div>
      )}
    </div>
  );
}

function SortHeader({
  t,
  label,
  field,
  view,
}: {
  t: AdminT;
  label: string;
  field: Exclude<CatalogSort, "newest">;
  view: CatalogView;
}) {
  const active = view.sort === field;
  return (
    <th
      scope="col"
      aria-sort={active ? (view.direction === "asc" ? "ascending" : "descending") : "none"}
      className="whitespace-nowrap px-2 py-4 font-semibold"
    >
      <SortLink t={t} label={label} field={field} view={view} />
    </th>
  );
}
function SortLink({
  t,
  label,
  field,
  view,
}: {
  t: AdminT;
  label: string;
  field: Exclude<CatalogSort, "newest">;
  view: CatalogView;
}) {
  const active = view.sort === field;
  const next: CatalogDirection = active && view.direction === "desc" ? "asc" : "desc";
  const Icon = active ? (view.direction === "asc" ? ArrowUpIcon : ArrowDownIcon) : ArrowsUpDownIcon;
  return (
    <Link
      href={catalogUrl(1, { ...view, sort: field, direction: next })}
      scroll={false}
      className={
        "inline-flex items-center gap-1 rounded hover:text-primary " +
        (active ? "text-[var(--action-text)]" : "")
      }
      aria-label={label + " · " + (next === "asc" ? t("catalog.asc") : t("catalog.desc"))}
    >
      {label}
      <span className="inline-grid size-4 shrink-0 place-items-center">
        <Icon className="size-3.5" aria-hidden="true" />
      </span>
    </Link>
  );
}
