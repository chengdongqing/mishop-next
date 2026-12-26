"use client";
import { localizeShopError } from "@/i18n/shop/errors";
import { useShopFormats, useShopT } from "@/i18n/shop/client";

import Decimal from "decimal.js";
import Button, { ButtonLink } from "@/components/ui/button";
import popup from "@/components/ui/popup";
import { useCart } from "@/contexts/cart-context";
import { useProduct } from "@/contexts/product-context";
import { useUserInfo } from "@/contexts/user-info-context";
import {
  addFavoriteProduct,
  deleteFavoriteProduct,
  existsFavoriteProduct,
} from "@/services/favorite-products";
import { DetailProduct, ProductSku } from "@/types/product";
import { CheckCircleIcon, HeartIcon } from "@heroicons/react/24/outline";
import { HeartIcon as SolidHeartIcon } from "@heroicons/react/24/solid";
import clsx from "clsx";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import styles from "./styles.module.css";
import ProductGallery from "./product-gallery";
import useSkus from "./useSkus";

export default function ProductContent({
  nativeRequired = false,
  nativeAvailable = false,
}: {
  nativeRequired?: boolean;
  nativeAvailable?: boolean;
} = {}) {
  const t = useShopT();
  const { price } = useShopFormats();
  const { product } = useProduct();
  const viewer = useUserInfo();
  const selection = useSkus(product.skus);
  const sku = selection.activeSku;
  if (!sku)
    return (
      <>
        <ProductGallery key={product.id} pictures={[product.pictureUrl]} />
        <div className="shop-panel min-w-0 p-6">
          <h1 className="shop-heading">{product.name}</h1>
          <p className="mt-2 text-[var(--color-text-secondary)]">{product.description}</p>
          <p role="status" className="my-6">
            {t("shop.noSku")}
          </p>
          <ButtonLink href="/search?onlyAvailable=1">{t("shop.availableProducts")}</ButtonLink>
        </div>
      </>
    );
  const fullName = [product.name, sku.name].join(" ");
  return (
    <>
      <ProductGallery key={sku.id} pictures={sku.gallery.length ? sku.gallery : [sku.pictureUrl]} />
      <div className="shop-panel min-w-0 p-6">
        <h1 className={"shop-heading"}>{product.name}</h1>
        {!!product.description && (
          <p className={"mt-2 text-[var(--color-text-muted)]"}>{product.description}</p>
        )}
        <div className={"py-3"}>
          <span className={"text-primary shop-price text-2xl"}>{price(sku?.price)}</span>
          {!!sku?.originalPrice && new Decimal(sku.originalPrice).gt(sku.price) && (
            <span className={"ms-1.5 text-[var(--color-text-muted)] line-through"}>
              {price(sku.originalPrice)}
            </span>
          )}
        </div>
        <div className={"border-primary mt-3 border-t-1"} />
        <ProductSkus {...selection} />
        <SelectedInfo name={fullName} amount={sku?.price} />
        <div className={"mt-2.5 mb-5 flex flex-wrap gap-2.5"}>
          {nativeRequired ? (
            nativeAvailable ? (
              <ButtonLink
                href={`/products/${product.id}/customize?sku=${sku.id}`}
                className="!h-[54] !w-[300] !text-base"
              >
                {t("shop.customize")}
              </ButtonLink>
            ) : (
              <Button disabled>{t("shop.customUnavailable")}</Button>
            )
          ) : (
            <AddToCartButton product={product} name={fullName} sku={sku} />
          )}
          <FavoriteButton key={product.id + "-" + viewer?.id} sku={sku} />
        </div>
        {nativeRequired && nativeAvailable && (
          <p className="mb-5 text-sm text-neutral-600" role="status">
            {t("shop.previewOnly")}
          </p>
        )}
        <ServiceGuarantee />
      </div>
    </>
  );
}
function ProductSkus({ categories, activeSkus, switchSku, notice }: ReturnType<typeof useSkus>) {
  const t = useShopT();
  return (
    <div>
      {categories.map((item) => (
        <div key={item.name} className={"mt-[26]"}>
          <div className={"mb-3 shop-section-heading"}>
            {t("shop.selectVariant", { name: item.name })}
          </div>
          <div className={"grid grid-cols-2 gap-3"}>
            {item.values.map((item1) => (
              <button
                type="button"
                key={item1}
                disabled={item.unavailable.includes(item1)}
                title={item.unavailable.includes(item1) ? t("shop.skuUnsupported") : undefined}
                aria-pressed={activeSkus[item.name] === item1}
                className={clsx(
                  "shop-option flex min-h-[44px] px-3 py-2 cursor-pointer items-center justify-center border-1 text-base duration-200 ease-in-out select-none",
                  "enabled:hover:text-primary enabled:hover:border-[var(--color-primary)] disabled:cursor-not-allowed disabled:border-neutral-200 disabled:text-neutral-400",
                  activeSkus[item.name] === item1
                    ? "text-primary border-[var(--color-primary)]"
                    : "border-primary text-[var(--color-text-muted)]",
                )}
                onClick={() => switchSku(item.name, item1)}
              >
                {item1}
                {item.soldOut.includes(item1) && (
                  <span className="ms-2 text-xs">{t("shop.outOfStock")}</span>
                )}
              </button>
            ))}
          </div>
        </div>
      ))}
      <p role="status" className="mt-2 text-sm text-neutral-600 empty:hidden">
        {notice}
      </p>
    </div>
  );
}

function SelectedInfo({ name, amount }: { name?: string; amount?: string }) {
  const t = useShopT();
  const { price } = useShopFormats();
  return (
    <div className={"shop-soft-panel my-6 p-6"}>
      <div className={"flex justify-between gap-2 text-[var(--color-text-secondary)]"}>
        <span>{name}</span>
        <span>{price(amount)}</span>
      </div>
      <div className={"text-primary shop-price mt-4 text-2xl"}>
        {t("shop.selectedTotal")}
        {price(amount)}
      </div>
    </div>
  );
}

function AddToCartButton({
  product,
  name,
  sku,
}: {
  product: DetailProduct;
  name: string;
  sku: ProductSku;
}) {
  const t = useShopT();
  const router = useRouter();
  const { addToCart } = useCart();
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      disabled={sku.stocks <= 0}
      loading={isPending}
      className={"!h-[54] !w-[300] !text-base"}
      onClick={() => {
        startTransition(async () => {
          try {
            await addToCart({
              productId: product.id,
              productSlug: product.slug,
              productName: product.name,
              fullName: name,
              skuId: sku.id,
              attributeRevision: sku.attributeRevision,
              skuName: sku.name,
              price: sku.price,
              pictureUrl: sku.pictureUrl,
              quantity: 1,
              checked: true,
              limits: sku.limits,
              stocks: sku.stocks,
            });
            router.push(`/cart/success/${encodeURIComponent(name)}`);
          } catch (e) {
            if (e instanceof Error) {
              popup.alert(localizeShopError(t, e.message));
            }
          }
        });
      }}
    >
      {sku.stocks > 0 ? t("shop.addCart") : t("shop.skuOut")}
    </Button>
  );
}

function FavoriteButton({ sku }: { sku: ProductSku }) {
  const t = useShopT();
  const { price: _unusedPrice } = useShopFormats();
  const { product } = useProduct();
  const userId = useUserInfo()?.id;
  const hasLogin = !!userId;
  const [liked, setLiked] = useState(false);
  const [animate, setAnimate] = useState(false);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!product.id || !userId) return;
    let active = true;

    startTransition(async () => {
      const exists = await existsFavoriteProduct(product.id);
      if (active) setLiked(exists);
    });
    return () => {
      active = false;
    };
  }, [product.id, userId]);

  const router = useRouter();
  const pathname = usePathname();

  function toggleLiked() {
    if (!hasLogin) {
      router.push(`/auth/signin?callback=${encodeURIComponent(pathname)}`);
      return;
    }

    startTransition(async () => {
      const res = liked
        ? await deleteFavoriteProduct(product.id)
        : await addFavoriteProduct(sku.id);
      if (res.ok) {
        setAnimate(true);
        setLiked(!liked);
      } else {
        popup.alert(res.error);
      }
    });
  }

  return (
    <Button
      gray
      aria-pressed={liked}
      disabled={isPending}
      className={"!h-[54] !w-[142] !text-base"}
      onClick={toggleLiked}
    >
      {liked ? (
        <>
          <SolidHeartIcon className={"me-1 w-5.5 text-[var(--color-error)]"} />
          {animate && (
            <SolidHeartIcon
              className={clsx("me-1 w-[60] text-[var(--color-error)]", styles.animation)}
            />
          )}
        </>
      ) : (
        <HeartIcon className={"me-1 w-5.5"} />
      )}
      {t("shop.like")}
    </Button>
  );
}

function ServiceGuarantee() {
  const t = useShopT();
  return (
    <div className={"mt-5 mb-2.5 flex flex-wrap gap-4"}>
      {[t("shop.return7"), t("shop.priceProtection")].map((item) => (
        <div key={item} className={"flex items-center text-[var(--color-text-secondary)]"}>
          <CheckCircleIcon className={"me-1 w-6"} />
          {item}
        </div>
      ))}
    </div>
  );
}
