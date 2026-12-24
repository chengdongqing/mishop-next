import Link from "next/link";
import { forbidden } from "next/navigation";
import { readTaxonomy } from "@/modules/admin/taxonomy";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import NewProductForm from "./form";
export const metadata = { title: "新增商品 · 商城管理", robots: { index: false, follow: false } };
export default async function NewProductPage() {
  const { categories, canCreate } = await readTaxonomy();
  if (!canCreate) forbidden();
  return (
    <section className="space-y-5">
      <Link
        href="/admin/products"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-primary"
      >
        <ArrowLeftIcon className="size-4" />
        返回商品管理
      </Link>
      <header className="rounded-2xl border border-orange-100 bg-gradient-to-br from-white to-orange-50 p-6">
        <p className="mb-2 text-xs font-semibold text-[var(--action-text)]">商品中心 / 新增商品</p>
        <h1 className="text-3xl font-semibold">新增商品</h1>
        <p className="mt-2 text-sm text-neutral-600">
          先建立商品草稿，补全图片和销售规格、核对库存后再上架。
        </p>
      </header>
      <NewProductForm
        categories={categories.map((row) => ({
          id: row.id,
          name: row.name,
          parentId: row.parentId,
        }))}
      />
    </section>
  );
}
