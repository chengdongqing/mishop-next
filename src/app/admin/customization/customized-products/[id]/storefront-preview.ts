/** Same public buyer route as catalog/list. The existing saved binding can
 * open its public product independently of whether the customization is published
 * or the editor has unsaved changes. The buyer route alone decides availability. */
export function storefrontPreviewUrl(input: {
  productId: number;
  productEnabled: boolean;
  revision: number;
}): string | undefined {
  if (
    !Number.isSafeInteger(input.productId) ||
    input.productId <= 0 ||
    !input.productEnabled ||
    !Number.isSafeInteger(input.revision) ||
    input.revision <= 0
  )
    return undefined;
  return `/products/${input.productId}/buy`;
}
