import { isCustomizationSchemaMissing } from "@/modules/customization/product-binding-errors";
import { listCustomizationProducts } from "@/modules/customization/product-binding-read";
import { getAdminT } from "@/i18n/admin/server";
import ProductBindingTable, { CustomizationSchemaNotice } from "../table";

export async function generateMetadata() {
  const t = await getAdminT();
  return { title: t("binding.addProduct") };
}

export default async function AddCustomizedProductPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const raw = await searchParams;
  const q = typeof raw.q === "string" ? raw.q.trim().slice(0, 100) : "";
  const page =
    typeof raw.page === "string" && /^[1-9]\d{0,6}$/.test(raw.page) ? Number(raw.page) : 1;
  let model;
  try {
    model = await listCustomizationProducts(page, q, "available");
  } catch (error) {
    if (isCustomizationSchemaMissing(error)) return <CustomizationSchemaNotice />;
    throw error;
  }
  return (
    <ProductBindingTable
      items={model.products}
      total={model.total}
      pageSize={model.pageSize}
      page={page}
      query={q}
      mode="available"
      editable={model.editable}
    />
  );
}
