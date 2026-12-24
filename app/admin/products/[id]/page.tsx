import { notFound } from "next/navigation";
import Link from "next/link";
import { getEditor } from "@/modules/admin/editor";
import Editor from "./editor";

export const metadata = {
  title: "商品资料与规格 · 商城管理",
  robots: { index: false, follow: false },
};
export default async function ProductAdmin({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) notFound();
  const model = await getEditor(Number(id));
  return (
    <section className="min-w-0">
      <div className="mb-6 flex items-center justify-between">
        <Link
          href="/admin/products"
          className="text-sm font-medium text-[var(--action-text)] hover:underline"
        >
          ← 商品管理
        </Link>
        <span className="text-sm text-neutral-500">商品编号 {id}</span>
      </div>
      <Editor key={model.version} model={model} />
    </section>
  );
}
