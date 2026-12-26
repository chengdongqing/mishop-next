import { isCustomizationSchemaMissing } from "@/modules/customization/product-binding-errors";
import { notFound } from "next/navigation";
import { listDesignOptions, readCustomizationDraft } from "@/modules/customization/product-binding";
import ProductBindingEditor from "./editor";
import { CustomizationSchemaNotice } from "../table";
import { nativeCheckoutUiMode } from "@/modules/customization/checkout-ui-readiness";
import { getAdminT } from "@/i18n/admin/server";
export async function generateMetadata() {
  const t = await getAdminT();
  return { title: t("binding.editMeta") };
}
export default async function CustomizeProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) notFound();
  let model, options;
  try {
    [model, options] = await Promise.all([
      readCustomizationDraft(Number(id)),
      listDesignOptions(""),
    ]);
  } catch (error) {
    if (isCustomizationSchemaMissing(error)) return <CustomizationSchemaNotice />;
    throw error;
  }
  return (
    <ProductBindingEditor
      key={model.product.id}
      model={model}
      initialOptions={options}
      checkoutTesting={Boolean(await nativeCheckoutUiMode())}
    />
  );
}
