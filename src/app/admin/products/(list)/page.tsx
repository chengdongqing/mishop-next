import { Suspense } from "react";
import AdminPageHeader from "@/components/admin/page-header";
type AdminT = Awaited<ReturnType<typeof getAdminT>>;
import { getAdminT } from "@/i18n/admin/server";
import ProductListActions, {
  ProductPublicationStatus,
  ProductListPosition,
} from "../product-list-actions";
import AdminCollectionView from "@/components/admin/collection-view";
import { AdminCollectionAction } from "@/components/admin/collection-controls";
import { CollectionRows, CollectionCards } from "@/components/admin/collection-loading";
import { RouteLoadingScope } from "@/components/ui/pagination/route-loading";
import { RouteSegmentedControl } from "@/components/ui/segmented-control";
import { collectionViewClasses } from "@/components/admin/collection-view-styles";
import {
  catalogFilters,
  readCatalog,
  type CatalogFilter,
  type CatalogSort,
  type CatalogDirection,
} from "@/modules/admin/catalog";
import Link from "next/link";
import { RoutePagination } from "@/components/ui/pagination";
import CatalogSearchForm from "../search-form";
import Decimal from "decimal.js";
import ProductThumbnail from "../thumbnail";
import { catalogDetailUrl, catalogUrl, type CatalogView } from "../query";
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
  const key = catalogUrl(current, view);
  const result = readCatalog(current, false, key, view);
  return (
    <section className="min-w-0 space-y-5">
      <AdminPageHeader
        title={t("nav.products")}
        description={t("catalog.productDesc")}
        actions={
          <Suspense fallback={null}>
            <ProductActions result={result} />
          </Suspense>
        }
      />
      <RouteLoadingScope>
        <section data-admin-collection-surface className="min-w-0">
          <AdminCollectionView
            collection="products"
            refresh
            search={
              <CatalogSearchForm
                filter={filter}
                query={query}
                category={category}
                categories={result.then((data) => data.categories)}
                sort={sort}
                direction={direction}
              />
            }
            filters={
              <div className="mt-4 overflow-x-auto pb-3">
                <RouteSegmentedControl
                  label={t("catalog.productFilter")}
                  value={filter}
                  className="max-w-none!"
                  options={catalogFilters.map((value) => ({
                    value,
                    label: labels[value],
                    href: catalogUrl(1, { ...view, filter: value }),
                  }))}
                />
              </div>
            }
            list={
              <div className="overflow-x-auto">
                <table
                  data-catalog-product-table
                  className="w-full min-w-[820px] table-fixed text-center tabular-nums"
                >
                  <colgroup>
                    <col style={{ width: "26%" }} />
                    <col style={{ width: "10%" }} />
                    <col style={{ width: "15%" }} />
                    <col style={{ width: "10%" }} />
                    <col style={{ width: "13%" }} />
                    <col style={{ width: "10%" }} />
                    <col style={{ width: "116px" }} />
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
                      <SortHeader t={t} label={t("catalog.sales")} field="sales" view={view} />
                      <SortHeader t={t} label={t("catalog.stockSku")} field="stock" view={view} />
                      <th scope="col" className="px-2 py-4 font-semibold">
                        {t("common.status")}
                      </th>
                      <th data-catalog-actions scope="col" className="px-2 py-4 font-semibold">
                        {t("common.actions")}
                      </th>
                    </tr>
                  </thead>
                  <Suspense
                    key={key}
                    fallback={
                      <CollectionRows columns={7} product loading count={0}>
                        {null}
                      </CollectionRows>
                    }
                  >
                    <ProductRows result={result} />
                  </Suspense>
                </table>
              </div>
            }
            grid={<ProductGrid t={t} result={result} view={view} />}
          />
          <Suspense key={key} fallback={<div className="h-16" />}>
            <Footer result={result} label={labels[filter]} current={current} view={view} />
          </Suspense>{" "}
        </section>
      </RouteLoadingScope>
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
function ProductGrid({ t, result, view }: Data & { t: AdminT; view: CatalogView }) {
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-neutral-600">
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
      <Suspense key={catalogUrl(1, view)} fallback={<CollectionCards loading count={0} />}>
        <ProductCards result={result} />
      </Suspense>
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
type Data = { result: ReturnType<typeof readCatalog> };
async function ProductActions({ result }: Data) {
  const [{ canCreate, canImport }, t] = await Promise.all([result, getAdminT()]);
  return (
    <>
      {canImport && (
        <AdminCollectionAction kind="import" href="/admin/products/import" documentNavigation>
          {t("common.import")}
        </AdminCollectionAction>
      )}
      {canCreate && (
        <AdminCollectionAction kind="create" href="/admin/products/new" documentNavigation />
      )}
    </>
  );
}
function productActionProps({ id, name, enabled }: CatalogItem) {
  return { id, name, enabled, detailHref: catalogDetailUrl(id) };
}
async function ProductRows({ result }: Data) {
  const [{ items, canPublish, canDelete }, t] = await Promise.all([result, getAdminT()]);
  return (
    <CollectionRows columns={7} count={items.length} product>
      <ProductListPosition />
      {items.map((item) => {
        const actions = productActionProps(item);
        return (
          <tr
            key={item.id}
            id={`product-${item.id}`}
            className="border-t border-neutral-100 align-middle hover:bg-neutral-50"
          >
            <th
              scope="row"
              aria-label={item.name}
              className="min-w-[210px] max-w-[250px] px-3 py-4 text-start font-normal"
            >
              <div className="flex items-center gap-3">
                <Link
                  href={actions.detailHref}
                  scroll={false}
                  className="shrink-0 cursor-pointer rounded-lg"
                  aria-label={t("catalog.viewProduct", { name: item.name })}
                >
                  <ProductThumbnail
                    key={item.pictureUrl}
                    src={item.pictureUrl}
                    transitionProductId={item.id}
                    rememberTransitionSource
                  />
                </Link>
                <div className="min-w-0">
                  <Link
                    href={actions.detailHref}
                    scroll={false}
                    className="line-clamp-2 cursor-pointer wrap-anywhere font-semibold text-neutral-900 hover:text-primary"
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
            <td className="px-2 py-4">
              <p className="font-semibold tabular-nums">{item.sales}</p>
              <p className="mt-1 text-[10px] text-neutral-500">{t("catalog.paidUnits")}</p>
            </td>
            <td className="whitespace-nowrap px-2 py-4">
              <ProductStock t={t} item={item} />
            </td>
            <td className="whitespace-nowrap px-2 py-4">
              <ProductPublicationStatus {...actions} canPublish={canPublish} />
            </td>
            <td data-catalog-actions className="px-1 py-4">
              <ProductListActions {...actions} canDelete={canDelete} />
            </td>
          </tr>
        );
      })}
      {!items.length && (
        <tr>
          <td colSpan={7} className="p-14 text-center">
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
    </CollectionRows>
  );
}
async function ProductCards({ result }: Data) {
  const [{ items, canPublish, canDelete }, t] = await Promise.all([result, getAdminT()]);
  return (
    <CollectionCards count={items.length}>
      {items.length ? (
        <div
          data-admin-collection-grid
          className={collectionViewClasses.grid}
          aria-label={t("catalog.gridProducts")}
        >
          <ProductListPosition />
          {items.map((item) => {
            const actions = productActionProps(item);
            return (
              <article
                className={collectionViewClasses.card}
                id={`product-${item.id}`}
                key={item.id}
                aria-label={item.name}
              >
                <Link
                  href={actions.detailHref}
                  scroll={false}
                  className={`${collectionViewClasses.cardImage} cursor-pointer`}
                  aria-label={t("catalog.viewProduct", { name: item.name })}
                >
                  <ProductThumbnail
                    src={item.pictureUrl}
                    large
                    transitionProductId={item.id}
                    rememberTransitionSource
                  />
                </Link>
                <div className={collectionViewClasses.cardBody}>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
                    <span>
                      {item.categoryName ?? t("catalog.uncategorized")} · #{item.id}
                    </span>
                    <ProductPublicationStatus {...actions} canPublish={canPublish} />
                  </div>
                  <Link
                    href={actions.detailHref}
                    scroll={false}
                    title={item.name}
                    className="my-2 block line-clamp-2 cursor-pointer wrap-anywhere text-[15px] font-semibold text-neutral-900 hover:text-primary"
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
                    </div>
                  </div>
                </div>
                <div
                  data-admin-collection-card-actions
                  className={collectionViewClasses.cardActions}
                >
                  <ProductListActions {...actions} canDelete={canDelete} />
                </div>
              </article>
            );
          })}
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
    </CollectionCards>
  );
}
async function Footer({
  result,
  current,
  label,
  view,
}: Data & { current: number; label: string; view: CatalogView }) {
  const [{ total, pageSize }, t] = await Promise.all([result, getAdminT()]);
  return (
    <>
      <p className="sr-only" role="status">
        {t("catalog.resultProducts", { label: label, n: total })}
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--glass-border)] pt-4">
        <span className="text-xs text-neutral-500">{t("catalog.pageSize", { n: pageSize })}</span>
        <RoutePagination
          compact
          showTotal
          current={current}
          total={total}
          pageSize={pageSize}
          href={catalogUrl(2, view)}
        />
      </div>
    </>
  );
}
