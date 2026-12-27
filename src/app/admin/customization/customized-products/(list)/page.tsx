import { Suspense } from "react";
import { isCustomizationSchemaMissing } from "@/modules/customization/product-binding-errors";
import {
  customizationListStatus,
  listCustomizationProducts,
} from "@/modules/customization/product-binding-read";
import ProductBindingTable, { CustomizationSchemaNotice } from "../table";

import { nativeCheckoutUiMode } from "@/modules/customization/checkout-ui-mode";
import { getAdminT } from "@/i18n/admin/server";
export async function generateMetadata() {
  const t = await getAdminT();
  return { title: t("binding.meta") };
}
export default async function CustomizedProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; status?: string }>;
}) {
  const raw = await searchParams;
  const q = typeof raw.q === "string" ? raw.q.trim().slice(0, 100) : "";
  const page =
    typeof raw.page === "string" && /^[1-9]\d{0,6}$/.test(raw.page) ? Number(raw.page) : 1;
  const status = customizationListStatus(raw.status);
  return (
    <Suspense
      fallback={
        <ProductBindingTable
          loading
          items={[]}
          total={0}
          pageSize={25}
          page={page}
          query={q}
          editable={false}
          status={status}
        />
      }
    >
      <Results page={page} q={q} status={status} />
    </Suspense>
  );
}
async function Results({
  page,
  q,
  status,
}: {
  page: number;
  q: string;
  status: ReturnType<typeof customizationListStatus>;
}) {
  let model;
  try {
    model = await listCustomizationProducts(page, q, "configured", status);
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
      editable={model.editable}
      publishable={model.publishable}
      checkoutTesting={Boolean(await nativeCheckoutUiMode())}
      status={status}
    />
  );
}
