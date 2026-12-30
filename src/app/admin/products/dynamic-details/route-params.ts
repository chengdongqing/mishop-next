import "server-only";
import { notFound } from "next/navigation";
import { parseDynamicPageId } from "@/modules/products/presentation";
export function dynamicEditorParams(query: {
  product?: string | string[];
  copy?: string | string[];
}) {
  const product = parseDynamicPageId(query.product);
  if (query.product !== undefined && !product) notFound();
  const copy = parseDynamicPageId(query.copy);
  if (query.copy !== undefined && !copy) notFound();
  return { productId: product, copy };
}
