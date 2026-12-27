import { Suspense } from "react";
import { getAdminT } from "@/i18n/admin/server";
import Link from "next/link";
import { forbidden } from "next/navigation";
import { readTaxonomy } from "@/modules/admin/taxonomy";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import NewProductForm from "./form";
export async function generateMetadata() {
  const t = await getAdminT();
  return { title: t("catalog.newProductTitle"), robots: { index: false, follow: false } };
}
export default async function NewProductPage() {
  const t = await getAdminT();

  return (
    <section className="space-y-5">
      <Link
        href="/admin/products"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-primary"
      >
        <ArrowLeftIcon className="size-4 rtl:rotate-180" aria-hidden="true" />
        {t("catalog.backProducts")}
      </Link>
      <header className="rounded-2xl border admin-page-hero p-6">
        <h1 className="text-3xl font-semibold">{t("catalog.newProduct")}</h1>
        <p className="mt-2 text-sm text-neutral-600">{t("catalog.createProductNote")}</p>
      </header>
      <Suspense fallback={<NewProductForm loading categories={[]} />}>
        <AuthorizedForm />
      </Suspense>{" "}
    </section>
  );
}
async function AuthorizedForm() {
  const { categories, canCreate } = await readTaxonomy();
  if (!canCreate) forbidden();
  return (
    <NewProductForm
      categories={categories.map((row) => ({
        id: row.id,
        name: row.name,
        parentId: row.parentId,
      }))}
    />
  );
}
