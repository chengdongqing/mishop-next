import { getAdminT } from "@/i18n/admin/server";
import Link from "next/link";
import { readTaxonomy } from "@/modules/admin/taxonomy";
import { first, type Query } from "@/lib/query";
import ContentEdit, { type Field } from "../home/content-edit";
import { updateTaxonomy } from "./actions";
import ProductThumbnail from "../products/thumbnail";
import type { productCategories, productLabels } from "@/lib/schema";
export const metadata = { title: "分类与标签 · 商城管理", robots: { index: false, follow: false } };
export default async function CategoryPage({ searchParams }: { searchParams: Promise<Query> }) {
  const t = await getAdminT();
  const query = await searchParams,
    view = first(query.view) === "labels" ? "labels" : "categories";
  const { categories, labels, canEdit } = await readTaxonomy();
  const roots = categories.filter((c) => c.parentId === 0);
  const categoryFields = (row?: typeof productCategories.$inferSelect): Field[] => [
    { name: "name", label: t("ops.category.name"), required: true, value: row?.name },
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
    { name: "sortNo", label: t("ops.sort.number"), type: "number", value: row?.sortNo ?? 0 },
  ];
  const labelFields = (row?: typeof productLabels.$inferSelect): Field[] => [
    { name: "name", label: t("ops.tag.name"), required: true, value: row?.name },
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
  const sorted = roots.flatMap((root) => [
    root,
    ...categories.filter((c) => c.parentId === root.id),
  ]);
  const orphans = categories.filter((c) => !sorted.some((row) => row.id === c.id));
  return (
    <section className="space-y-5 min-w-0">
      <header className="rounded-2xl border admin-page-hero admin-page-hero-soft p-6">
        <p className="mb-2 text-xs font-semibold tracking-wider text-[var(--action-text)]">
          {t("ops.category.crumb")}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">{t("nav.categories")}</h1>
        <p className="mt-2 text-sm text-neutral-600">{t("ops.category.info")}</p>
      </header>
      <div className="grid grid-cols-3 gap-3">
        {[
          [t("ops.category.root"), roots.length],
          [t("ops.category.child"), categories.length - roots.length],
          [t("ops.tag.products"), labels.length],
        ].map(([name, value]) => (
          <div key={name} className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-neutral-500">{name}</p>
            <p className="mt-2 text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </div>
      <section className="rounded-xl border border-neutral-200 bg-white shadow-sm">
        <div className="flex justify-between items-center border-b border-neutral-200 p-5">
          <nav className="flex gap-2" aria-label={t("ops.category.module")}>
            {[
              ["categories", t("ops.category.manage")],
              ["labels", t("ops.tag.manage")],
            ].map(([key, name]) => (
              <Link
                key={key}
                href={key === "categories" ? "/admin/categories" : "/admin/categories?view=labels"}
                scroll={false}
                aria-current={view === key ? "page" : undefined}
                className={
                  "rounded-lg px-4 py-2 text-sm font-medium " +
                  (view === key
                    ? "bg-orange-50 text-[#ae4200]"
                    : "text-neutral-600 hover:bg-neutral-100")
                }
              >
                {name}
              </Link>
            ))}
          </nav>
          {canEdit &&
            (view === "categories" ? (
              <ContentEdit
                kind="category"
                label={t("ops.category.add")}
                fields={categoryFields()}
                save={updateTaxonomy}
              />
            ) : (
              <ContentEdit
                kind="label"
                label={t("ops.tag.add")}
                fields={labelFields()}
                save={updateTaxonomy}
              />
            ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-center text-sm">
            <thead className="bg-neutral-50 text-xs text-neutral-600">
              <tr>
                <th scope="col" className="p-4 text-start">
                  {view === "categories" ? t("ops.category.name") : t("ops.tag.name")}
                </th>
                <th scope="col">{t("ops.category.belongs")}</th>
                <th scope="col">{t("ops.category.related")}</th>
                {view === "categories" && <th scope="col">{t("ops.sort")}</th>}
                <th scope="col">{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {view === "categories"
                ? [...sorted, ...orphans].map((row) => (
                    <tr key={row.id} className="border-t border-neutral-100 hover:bg-neutral-50">
                      <th
                        scope="row"
                        className={"p-4 text-start font-normal " + (row.parentId ? "pl-12" : "")}
                      >
                        <div className="flex items-center gap-3">
                          <ProductThumbnail src={row.pictureUrl} />
                          <div>
                            <p className="font-semibold">{row.name}</p>
                            <p className="text-xs text-neutral-500">
                              #{row.id} ·{" "}
                              {row.parentId ? t("ops.category.child") : t("ops.category.root")}
                            </p>
                          </div>
                        </div>
                      </th>
                      <td>
                        {row.parentId === 0
                          ? "—"
                          : (roots.find((c) => c.id === row.parentId)?.name ??
                            t("ops.category.missingParent"))}
                      </td>
                      <td>
                        <Link
                          href={"/admin/products?category=" + row.id}
                          className="text-primary hover:underline"
                        >
                          {row.products} 件
                        </Link>
                      </td>
                      <td>{row.sortNo}</td>
                      <td>
                        {canEdit ? (
                          <ContentEdit
                            kind="category"
                            id={row.id}
                            fields={categoryFields(row)}
                            save={updateTaxonomy}
                          />
                        ) : (
                          t("ops.readonly")
                        )}
                      </td>
                    </tr>
                  ))
                : labels.map((row) => (
                    <tr key={row.id} className="border-t border-neutral-100 hover:bg-neutral-50">
                      <th scope="row" className="p-4 text-start font-normal">
                        <div className="flex items-center gap-3">
                          <ProductThumbnail src={row.pictureUrl} />
                          <div>
                            <p className="font-semibold">{row.name}</p>
                            <p className="text-xs text-neutral-500">#{row.id}</p>
                          </div>
                        </div>
                      </th>
                      <td>
                        {categories.find((c) => c.id === row.categoryId)?.name ??
                          t("ops.category.missing")}
                      </td>
                      <td>{row.products} 件</td>
                      <td>
                        {canEdit ? (
                          <ContentEdit
                            kind="label"
                            id={row.id}
                            fields={labelFields(row)}
                            save={updateTaxonomy}
                          />
                        ) : (
                          t("ops.readonly")
                        )}
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
        {view === "categories" && !categories.length && (
          <p className="py-10 text-center text-sm text-neutral-500">{t("ops.category.empty")}</p>
        )}
        {view === "labels" && !labels.length && (
          <p className="py-10 text-center text-sm text-neutral-500">{t("ops.tag.empty")}</p>
        )}
      </section>
    </section>
  );
}
