import { Suspense } from "react";
import { Bar } from "@/components/admin/admin-skeleton";
import { Scaffold } from "@pod/components/Scaffold/Scaffold";
import StepCard from "./step-card";

import { isCustomizationSchemaMissing } from "@/modules/customization/product-binding-errors";
import { notFound } from "next/navigation";
import { listDesignOptions, readCustomizationDraft } from "@/modules/customization/product-binding";
import ProductBindingEditor from "./editor";
import { CustomizationSchemaNotice } from "../table";
import { nativeCheckoutUiMode } from "@/modules/customization/checkout-ui-mode";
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
  return (
    <Suspense key={id} fallback={<Loading />}>
      <Details id={id} />
    </Suspense>
  );
}
async function Details({ id }: { id: string }) {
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
async function Loading() {
  const t = await getAdminT();
  return (
    <Scaffold
      title={t("binding.editMeta")}
      cardWrap={false}
      actions={<Bar width="180px" height={40} />}
    >
      <div aria-busy="true" className="grid min-w-0 gap-5">
        <StepCard title={t("binding.basicInfo")}>
          {(["binding.campaignName", "binding.linkProduct", "binding.designs"] as const).map(
            (k, i) => (
              <div key={k} className="mb-5 flex flex-col items-start gap-2.5">
                <span className="font-medium">{t(k)}</span>
                <Bar width="min(100%,480px)" height={i === 1 ? 64 : 36} />
              </div>
            ),
          )}
        </StepCard>
      </div>
    </Scaffold>
  );
}
