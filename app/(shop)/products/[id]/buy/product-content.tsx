"use client";

import Decimal from "decimal.js";
import Button, { ButtonLink } from "@/components/ui/button";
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
  const viewer = useUserInfo();
  const selection = useSkus(product.skus);
  const sku = selection.activeSku;
  if (!sku)
    return (
      <>
        <ProductGallery key={product.id} pictures={[product.pictureUrl]} />
        <div className="pt-8">
          <h1 className="text-2xl">{product.name}</h1>
          <p className="mt-2 text-[var(--color-text-secondary)]">{product.description}</p>
          <p role="status" className="my-6">
            该商品暂无可选规格，暂时无法购买。
          </p>
          <ButtonLink href="/search?onlyAvailable=1">查看有货商品</ButtonLink>
        </div>
      </>
    );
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
          {!!sku?.originalPrice && new Decimal(sku.originalPrice).gt(sku.price) && (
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
          <FavoriteButton key={product.id + "-" + viewer?.id} sku={sku} />
        </div>
        <ServiceGuarantee />
      </div>
    </>
  );
}
function ProductSkus({ categories, activeSkus, switchSku, notice }: ReturnType<typeof useSkus>) {
  return (
    <div>
      {categories.map((item) => (
        <div key={item.name} className={"mt-[26]"}>
          <div className={"mb-3 text-lg"}>选择{item.name}</div>
          <div className={"grid grid-cols-2 gap-3"}>
            {item.values.map((item1) => (
              <button
                type="button"
                key={item1}
                disabled={item.unavailable.includes(item1)}
                title={item.unavailable.includes(item1) ? "当前规格组合不支持此选项" : undefined}
                aria-pressed={activeSkus[item.name] === item1}
                className={clsx(
                  "flex min-h-[44px] px-2 py-1 cursor-pointer items-center justify-center border-1 text-base duration-200 ease-in-out select-none",
                  "enabled:hover:text-primary enabled:hover:border-[var(--color-primary)] disabled:cursor-not-allowed disabled:border-neutral-200 disabled:text-neutral-400",
                  activeSkus[item.name] === item1
                    ? "text-primary border-[var(--color-primary)]"
                    : "border-primary text-[#757575]",
                )}
                onClick={() => switchSku(item.name, item1)}
              >
                {item1}
                {item.soldOut.includes(item1) && <span className="ml-2 text-xs">缺货</span>}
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
              popup.alert(e.message);
            }
          }
        });
      }}
    >
      {sku.stocks > 0 ? "加入购物车" : "该规格暂时缺货"}
    </Button>
  );
}

function FavoriteButton({ sku }: { sku: ProductSku }) {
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
        <div key={item} className={"flex items-center text-[var(--color-text-secondary)]"}>
          <CheckCircleIcon className={"mr-1 w-6"} />
          {item}
        </div>
      ))}
    </div>
  );
}
