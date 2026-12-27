/** The same storefront control styling inside the buy page and AntD portal. */
export const nativePurchaseButtonProps = {
  storefrontStyle: true,
  className: "!h-[54px] !w-[300px] !text-base max-w-full",
} as const;

export const nativePurchaseCartButtonProps = {
  ...nativePurchaseButtonProps,
  className: "!h-[54px] !w-full !text-base min-w-0",
} as const;

export const nativePurchaseFavoriteButtonProps = {
  storefrontStyle: true,
  className: "!h-[54px] !w-[54px] shrink-0",
} as const;
