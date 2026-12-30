import { CartFlashClock, CartFlashCountdown } from "./flash-clock";
import { flashT } from "@/i18n/flash-sale/messages";
import { useLocale } from "next-intl";
import { localizeShopError } from "@/i18n/shop/errors";
import { useShopFormats } from "@/i18n/shop/client";
import { useShopT } from "@/i18n/shop/client";
import { cartIssue, cartLineIdentity } from "@/modules/cart/state";
import Checkbox from "@/components/ui/checkbox";
import CloseIcon from "@/components/ui/close-icon";
import NumberInput from "@/components/ui/number-input";
import shopDialog from "@/components/ui/shop-dialog";
import { useCart } from "@/contexts/cart-context";
import { createProductUrl } from "@/lib/utils";
import { CartProduct } from "@/types/product";
import Decimal from "decimal.js";
import ProductImage from "@/components/ui/product-image";
import CustomizationSummary from "@/components/ui/customization-summary";
import Link from "next/link";
import { startTransition, useTransition } from "react";

export default function ProductTable() {
  const { products, refreshQuotes } = useCart();

  return (
    <CartFlashClock products={products} refresh={refreshQuotes}>
      <div className="shop-panel overflow-x-auto">
        <table className="w-full table-fixed bg-[var(--color-bg)]">
          <TableHeader />
          <tbody>
            {products.map((product, index) => (
              <ProductRow key={cartLineIdentity(product)} product={product} first={index === 0} />
            ))}
          </tbody>
        </table>
      </div>
    </CartFlashClock>
  );
}

function TableHeader() {
  const t = useShopT();
  const locale = useLocale();
  const { products, selectedProducts, setAllChecked } = useCart();
  const eligible = products.filter((product) => !product.skuDeleted);
  const selectedEligible = selectedProducts.filter((product) => !product.skuDeleted);
  const allChecked = eligible.length > 0 && selectedEligible.length === eligible.length;
  const [isPending, startTransition] = useTransition();

  return (
    <thead>
      <tr className={"h-[64px] bg-[var(--shop-surface-soft)]"}>
        <th className={"w-[110px] ps-6 font-medium text-[var(--color-text-primary)]"}>
          <Checkbox
            checked={allChecked}
            disabled={isPending || !eligible.length}
            indeterminate={!allChecked && selectedEligible.length > 0}
            onChange={(checked) => {
              startTransition(async () => {
                try {
                  await setAllChecked(checked);
                } catch (e) {
                  if (e instanceof Error) {
                    shopDialog.alert(localizeShopError(t, e.message, locale));
                  }
                }
              });
            }}
          >
            {t("shop.selectAll")}
          </Checkbox>
        </th>
        <th className={"w-[120px]"} aria-hidden={true} />
        <th className={"w-[380px] text-start font-medium text-[var(--color-text-primary)]"}>
          {t("shop.productName")}
        </th>
        <th className={"w-[140px] font-normal text-[var(--color-text-primary)]"}>
          {t("shop.unitPrice")}
        </th>
        <th className={"w-[150px] font-normal text-[var(--color-text-primary)]"}>
          {t("shop.quantity")}
        </th>
        <th className={"w-[120px] font-normal text-[var(--color-text-primary)]"}>
          {t("shop.subtotal")}
        </th>
        <th className={"w-[80px] font-normal text-[var(--color-text-primary)]"}>
          {t("shop.actions")}
        </th>
      </tr>
    </thead>
  );
}

function ProductRow({ product, first }: { product: CartProduct; first: boolean }) {
  const { price } = useShopFormats();
  const t = useShopT();
  const locale = useLocale();
  const { removeFromCart, acceptPrice, isSaving } = useCart();
  const f = flashT(locale);

  const linkUrl = createProductUrl({
    id: product.productId,
    slug: product.productSlug,
  });
  const issue = product.skuDeleted ? "规格已失效，请移除" : cartIssue(product);
  const subtotal = new Decimal(product.price).mul(product.quantity).toString();

  return (
    <tr className={"border-primary h-[116px] border-t-1"}>
      <td className={"w-[110px] ps-6"}>
        <ProductCheckbox product={product} />
      </td>
      <td className={"w-[120px]"}>
        {product.skuDeleted ? (
          <ProductImage
            src={product.pictureUrl}
            alt={product.fullName}
            loading={first ? "eager" : "lazy"}
            width={80}
            height={80}
          />
        ) : (
          <Link href={linkUrl}>
            <ProductImage
              src={product.pictureUrl}
              alt={product.fullName}
              loading={first ? "eager" : "lazy"}
              width={80}
              height={80}
            />
          </Link>
        )}
      </td>
      <td
        data-cart-product-name
        className={
          "w-[380px] max-w-[380px] py-4 text-base font-medium [overflow-wrap:anywhere] text-[var(--color-text-primary)]"
        }
      >
        {product.skuDeleted || product.enabled === false ? (
          <span
            className="line-clamp-2 whitespace-normal [text-overflow:ellipsis] [overflow-wrap:anywhere]"
            title={product.fullName}
          >
            {product.fullName}
          </span>
        ) : (
          <Link
            href={linkUrl}
            className="line-clamp-2 whitespace-normal [text-overflow:ellipsis] [overflow-wrap:anywhere]"
            title={product.fullName}
          >
            {product.fullName}
          </Link>
        )}
        {product.customization && (
          <CustomizationSummary
            display={product.customization.display}
            photoIds={product.customizationPhotoIds}
            effectPreviewUrl={product.customizationEffectPreviewUrl}
            feePerUnit={product.customizationFee}
            quantity={product.quantity}
            locale={locale}
          />
        )}
        {!product.skuDeleted && product.flashReprice && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm" role="status">
            <span className="text-[var(--color-error)]">
              {f(
                product.flashReprice.flashItemId == null ? "cartOfferExpired" : "cartOfferChanged",
              )}
            </span>
            <button
              type="button"
              disabled={
                isSaving ||
                product.enabled === false ||
                !!product.attributeIssue ||
                !!product.launchIssue
              }
              className="cursor-pointer font-medium text-[var(--action-text)] underline underline-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              onClick={() =>
                startTransition(async () => {
                  try {
                    await acceptPrice(product);
                  } catch (e) {
                    if (e instanceof Error)
                      shopDialog.alert(localizeShopError(t, e.message, locale));
                  }
                })
              }
            >
              {f("cartAcceptPrice")} · {price(product.flashReprice.price)}
            </button>
          </div>
        )}
        {issue && (product.skuDeleted || !product.flashReprice) && (
          <p className="mt-1 text-sm text-[var(--color-error)]">
            {localizeShopError(t, issue, locale)}
          </p>
        )}
      </td>
      <td className={"w-[140px] text-center text-base text-[var(--color-text-primary)]"}>
        {price(product.price)}
        {!product.skuDeleted &&
          product.ordinaryPrice &&
          product.flashItemId &&
          new Decimal(product.ordinaryPrice).gt(product.price) && (
            <del className="block text-xs text-[var(--color-text-muted)]">
              {price(product.ordinaryPrice)}
            </del>
          )}
        {!product.skuDeleted && <CartFlashCountdown product={product} />}
      </td>
      <td className={"w-[150px] text-center"}>
        {product.skuDeleted ||
        product.enabled === false ||
        product.stocks === 0 ||
        product.flashReprice ? (
          product.quantity
        ) : (
          <ProductQuantity product={product} />
        )}
      </td>
      <td className={"text-primary w-[120px] text-center text-base"}>{price(subtotal)}</td>
      <td className={"w-[80px] text-center"}>
        <CloseIcon
          aria-label={t("shop.removeProduct", { name: product.fullName })}
          size={24}
          onClick={() => remove(removeFromCart, product, t("shop.removeConfirm"))}
        />
      </td>
    </tr>
  );
}

function ProductCheckbox({ product }: { product: CartProduct }) {
  const t = useShopT();
  const locale = useLocale();
  const { setChecked } = useCart();

  return (
    <Checkbox
      checked={product.checked}
      disabled={product.skuDeleted && !product.checked}
      aria-label={t("shop.selectProduct", { name: product.fullName })}
      onChange={(checked) => {
        if (product.skuDeleted && checked) return;
        startTransition(async () => {
          try {
            await setChecked(product, checked);
          } catch (e) {
            if (e instanceof Error) {
              shopDialog.alert(localizeShopError(t, e.message, locale));
            }
          }
        });
      }}
    />
  );
}

function ProductQuantity({ product }: { product: CartProduct }) {
  const t = useShopT();
  const locale = useLocale();
  const { modifyCount, removeFromCart } = useCart();

  return (
    <NumberInput
      max={100}
      value={product.quantity}
      onChange={(quantity) => {
        startTransition(async () => {
          if (quantity) {
            try {
              await modifyCount(product, quantity);
            } catch (e) {
              if (e instanceof Error) {
                shopDialog.alert(localizeShopError(t, e.message, locale));
              }
            }
          } else {
            remove(removeFromCart, product, t("shop.removeConfirm"));
          }
        });
      }}
    />
  );
}

function remove(
  removeFromCart: (product: CartProduct) => Promise<void>,
  product: CartProduct,
  message: string,
) {
  shopDialog.confirm(message, {
    async onOk() {
      try {
        await removeFromCart(product);
      } catch (e) {
        if (e instanceof Error) {
          setTimeout(() => {
            shopDialog.alert(e.message);
          }, 600);
        }
      }
    },
  });
}
