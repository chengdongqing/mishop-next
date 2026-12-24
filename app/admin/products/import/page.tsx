import { forbidden } from "next/navigation";
import Link from "next/link";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import { readTaxonomy } from "@/modules/admin/taxonomy";
import ImportForm from "./form";
export const metadata = { title: "从小米官网导入 · 小米商城" };
export default async function ImportPage() {
  const { categories, labels, canImport } = await readTaxonomy();
  if (!canImport) forbidden();
  return (
    <section className="min-w-0 space-y-5">
      <Link
        href="/admin/products"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-primary"
      >
        <ArrowLeftIcon className="size-4" />
        返回商品管理
      </Link>
      <ImportForm
        categories={categories.map(({ id, name, parentId }) => ({ id, name, parentId }))}
        labels={labels.map(({ id, name, categoryId }) => ({ id, name, categoryId }))}
      />
    </section>
  );
}
