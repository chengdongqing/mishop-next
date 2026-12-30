import { Suspense } from "react";
import AdminPageHeader from "@/components/admin/page-header";
import { RouteLoadingScope } from "@/components/ui/pagination/route-loading";
import { getAdminT } from "@/i18n/admin/server";
import { first, type Query } from "@/lib/query";
import { readTaxonomy } from "@/modules/admin/taxonomy";
import ContentEdit, { type Field } from "../home/content-edit";
import { updateTaxonomy } from "./actions";
import type { productCategories, productLabels } from "@/lib/schema";
import { TaxonomyWorkspace, TaxonomyListSkeleton } from "./category-tree";
import TaxonomyActions from "./taxonomy-actions";
export const metadata = { title: "分类与标签 · 商城管理", robots: { index: false, follow: false } };
export default async function CategoryPage({ searchParams }: { searchParams: Promise<Query> }) {
  const t = await getAdminT();
  const view = first((await searchParams).view) === "labels" ? "labels" : "categories";
  return (
    <section className="space-y-5 min-w-0">
      <RouteLoadingScope>
        <Suspense
          fallback={
            <>
              <AdminPageHeader variant="workspace" title={t("nav.categories")} />
              <TaxonomyListSkeleton view={view} />
            </>
          }
        >
          <Loaded view={view} />
        </Suspense>
      </RouteLoadingScope>
    </section>
  );
}
async function Loaded({ view }: { view: "categories" | "labels" }) {
  return <Collection view={view} data={await readTaxonomy()} />;
}
async function Collection({
  data,
  view,
}: {
  data: Awaited<ReturnType<typeof readTaxonomy>>;
  view: "categories" | "labels";
}) {
  const t = await getAdminT();
  const { categories, labels, canEdit, labelOrderReady } = data;
  const roots = categories.filter((c) => c.parentId === 0);
  const categoryFields = (row?: typeof productCategories.$inferSelect): Field[] => [
    {
      name: "name",
      label: t("ops.category.name"),
      required: true,
      value: row?.name,
      translations: row?.translations,
    },
    {
      name: "parentId",
      label: t("ops.category.parent"),
      type: "select",
      value: String(row?.parentId ?? 0),
      options: [
        { value: "0", label: t("ops.category.root") },
        ...roots
          .filter((c) => c.id !== row?.id)
          .map((c) => ({ value: String(c.id), label: c.name })),
      ],
    },
    {
      name: "pictureUrl",
      media: "image",
      label: t("ops.category.image"),
      value: row?.pictureUrl ?? "",
    },
    {
      name: "sortNo",
      label: t("ops.sort.number"),
      type: "number",
      value: row?.sortNo ?? 0,
      hidden: true,
    },
  ];
  const labelFields = (row?: typeof productLabels.$inferSelect): Field[] => [
    {
      name: "name",
      label: t("ops.tag.name"),
      required: true,
      value: row?.name,
      translations: row?.translations,
    },
    {
      name: "categoryId",
      label: t("ops.category.belongs"),
      type: "select",
      value: String(row?.categoryId ?? categories[0]?.id ?? ""),
      options: categories.map((c) => ({
        value: String(c.id),
        label: (c.parentId ? roots.find((r) => r.id === c.parentId)?.name + " / " : "") + c.name,
      })),
    },
    {
      name: "pictureUrl",
      media: "image",
      label: t("ops.tag.image"),
      value: row?.pictureUrl ?? "",
    },
  ];
  return (
    <TaxonomyWorkspace
      view={view}
      canEdit={canEdit}
      labelOrderReady={labelOrderReady}
      categoryAction={
        canEdit ? (
          <ContentEdit kind="category" fields={categoryFields()} save={updateTaxonomy} />
        ) : null
      }
      labelAction={
        canEdit ? <ContentEdit kind="label" fields={labelFields()} save={updateTaxonomy} /> : null
      }
      categories={categories.map((row) => ({
        id: row.id,
        parentId: row.parentId,
        name: row.name,
        pictureUrl: row.pictureUrl,
        products: row.products,
        sortNo: row.sortNo,
        actions: canEdit ? (
          <TaxonomyActions kind="category" id={row.id} name={row.name}>
            <ContentEdit
              kind="category"
              id={row.id}
              fields={categoryFields(row)}
              save={updateTaxonomy}
            />
          </TaxonomyActions>
        ) : (
          t("ops.readonly")
        ),
      }))}
      labels={labels.map((row) => ({
        id: row.id,
        categoryId: row.categoryId,
        name: row.name,
        pictureUrl: row.pictureUrl,
        products: row.products,
        category:
          categories.find((c) => c.id === row.categoryId)?.name ?? t("ops.category.missing"),
        actions: canEdit ? (
          <TaxonomyActions kind="label" id={row.id} name={row.name}>
            <ContentEdit kind="label" id={row.id} fields={labelFields(row)} save={updateTaxonomy} />
          </TaxonomyActions>
        ) : (
          t("ops.readonly")
        ),
      }))}
    />
  );
}
