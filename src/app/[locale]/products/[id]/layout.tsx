import type { PropsWithChildren } from "react";
import ProductFrame from "./_frame";
import { loadPublicProduct, type Props } from "./_public";

export default async function Layout({ params, children }: PropsWithChildren<Props>) {
  const { product, locale } = await loadPublicProduct(params);
  return (
    <ProductFrame product={product} locale={locale}>
      {children}
    </ProductFrame>
  );
}
