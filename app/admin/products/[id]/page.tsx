import { getAdminT } from "@/i18n/admin/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getEditor } from "@/modules/admin/editor";
import Editor from "./editor";

export async function generateMetadata() {
  const t = await getAdminT();
  return { title: t("catalog.productDetailsTitle"), robots: { index: false, follow: false } };
}
export default async function ProductAdmin({ params }: { params: Promise<{ id: string }> }) {
  const t = await getAdminT();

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
          {t("catalog.backProductsArrow")}
        </Link>
        <span className="text-sm text-neutral-500">{t("catalog.productId", { n: id })}</span>
      </div>
      <Editor key={model.version} model={model} />
    </section>
  );
}
