import { Suspense } from "react";
import { getAdminT } from "@/i18n/admin/server";
import { forbidden } from "next/navigation";
import Link from "next/link";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import { readTaxonomy } from "@/modules/admin/taxonomy";
import ImportForm from "./form";
export async function generateMetadata() {
  const t = await getAdminT();
  return { title: t("catalog.importTitle") };
}
export default async function ImportPage() {
  const t = await getAdminT();

  return (
    <section className="min-w-0 space-y-5">
      <Link
        href="/admin/products"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-primary"
      >
        <ArrowLeftIcon className="size-4 rtl:rotate-180" aria-hidden="true" />
        {t("catalog.backProducts")}
      </Link>
      <Suspense fallback={<ImportForm loading categories={[]} labels={[]} />}>
        <AuthorizedForm />
      </Suspense>{" "}
    </section>
  );
}
async function AuthorizedForm() {
  const { categories, labels, canImport } = await readTaxonomy();
  if (!canImport) forbidden();
  return (
    <ImportForm
      categories={categories.map(({ id, name, parentId }) => ({ id, name, parentId }))}
      labels={labels.map(({ id, name, categoryId }) => ({ id, name, categoryId }))}
    />
  );
}
