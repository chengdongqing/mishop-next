"use client";

import Button from "@/components/ui/button";
import popup from "@/components/ui/popup";
import { useCart } from "@/contexts/cart-context";
import { useProduct } from "@/contexts/product-context";
import { useUserInfo } from "@/contexts/user-info-context";
import { formatAmount } from "@/lib/utils";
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

export default function ProductContent() {
  const { product } = useProduct();
  const selection = useSkus(product.skus);
  const sku = selection.activeSku;
  if (!sku) return <p className="col-span-full py-16 text-center">该商品暂无可购买的规格</p>;
  const fullName = [product.name, sku.name].join(" ");
  return (
    <>
      <ProductGallery key={sku.id} pictures={sku.gallery.length ? sku.gallery : [sku.pictureUrl]} />
      <div className="min-w-0">
        <h1 className={"text-2xl text-[#212121]"}>{product.name}</h1>
        {!!product.description && (
          <p className={"mt-2 text-[var(--color-text-muted)]"}>{product.description}</p>
        )}
        <div className={"py-3"}>
          <span className={"text-primary text-lg"}>{formatAmount(sku?.price)}元</span>
          {!!sku?.originalPrice && sku.originalPrice > sku.price && (
            <span className={"ml-1.5 text-[var(--color-text-muted)] line-through"}>
              {formatAmount(sku.originalPrice)}元
            </span>
          )}
        </div>
        <div className={"border-primary mt-3 border-t-1"} />
        <ProductSkus {...selection} />
        <SelectedInfo name={fullName} amount={sku?.price} />
        <div className={"mt-2.5 mb-5 flex gap-x-2.5"}>
          <AddToCartButton product={product} name={fullName} sku={sku} />
          <FavoriteButton sku={sku} />
        </div>
        <ServiceGuarantee />
      </div>
    </>
  );
}
function ProductSkus({ categories, activeSkus, switchSku }: ReturnType<typeof useSkus>) {
  return (
    <div>
      {categories.map((item) => (
        <div key={item.name} className={"mt-[26]"}>
          <div className={"mb-3 text-lg"}>选择{item.name}</div>
          <div className={"grid grid-cols-2 gap-3"}>
            {item.children.map((item1) => (
              <button
                type="button"
                key={item1}
                aria-pressed={activeSkus[item.name] === item1}
                className={clsx(
                  "flex min-h-[44px] px-2 py-1 cursor-pointer items-center justify-center border-1 text-base duration-200 ease-in-out select-none",
                  "hover:text-primary hover:border-[var(--color-primary)]",
                  activeSkus[item.name] === item1
                    ? "text-primary border-[var(--color-primary)]"
                    : "border-primary text-[#757575]",
                )}
                onClick={() => switchSku(item.name, item1)}
              >
                {item1}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function SelectedInfo({ name, amount }: { name?: string; amount?: string }) {
  return (
    <div className={"my-6 bg-[var(--color-field)] p-7"}>
      <div className={"flex justify-between gap-2 text-[var(--color-text-secondary)]"}>
        <span>{name}</span>
        <span>{formatAmount(amount)}元</span>
      </div>
      <div className={"text-primary mt-5 text-2xl"}>总计：{formatAmount(amount)}元</div>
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
  const router = useRouter();
  const { addToCart } = useCart();
  const [isPending, startTransition] = useTransition();

  return (
    <Button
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
              skuName: sku.name,
              price: sku.price,
              pictureUrl: sku.pictureUrl,
              quantity: 1,
              checked: true,
              limits: sku.limits,
            });
            router.push(`/cart/success/${encodeURIComponent(name)}`);
          } catch (e) {
            if (e instanceof Error) {
              popup.alert(e.message);
            }
          }
        });
      }}
    >
      加入购物车
    </Button>
  );
}

function FavoriteButton({ sku }: { sku: ProductSku }) {
  const { product } = useProduct();
  const hasLogin = !!useUserInfo();
  const [liked, setLiked] = useState(false);
  const [animate, setAnimate] = useState(false);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!product.id || !hasLogin) return;

    startTransition(async () => {
      const exists = await existsFavoriteProduct(product.id);
      setLiked(exists);
    });
  }, [product.id, hasLogin]);

  const router = useRouter();
  const pathname = usePathname();

  function toggleLiked() {
    if (!hasLogin) {
      router.push(`/auth/signin?callback=${encodeURIComponent(pathname)}`);
      return;
    }

    startTransition(async () => {
      const res = await (!liked ? addFavoriteProduct : deleteFavoriteProduct)(sku.id);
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
      disabled={isPending}
      className={"!h-[54] !w-[142] !text-base"}
      onClick={toggleLiked}
    >
      {liked ? (
        <>
          <SolidHeartIcon className={"mr-1 w-5.5 text-[var(--color-error)]"} />
          {animate && (
            <SolidHeartIcon
              className={clsx("mr-1 w-[60] text-[var(--color-error)]", styles.animation)}
            />
          )}
        </>
      ) : (
        <HeartIcon className={"mr-1 w-5.5"} />
      )}
      喜欢
    </Button>
  );
}

function ServiceGuarantee() {
  return (
    <div className={"mt-5 mb-2.5 flex flex-wrap gap-4"}>
      {["7天无理由退货", "7天价格保护"].map((item) => (
        <div key={item} className={"flex items-center text-[rgb(176,176,176)]"}>
          <CheckCircleIcon className={"mr-1 w-6"} />
          {item}
        </div>
      ))}
    </div>
  );
}
