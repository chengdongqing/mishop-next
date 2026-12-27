"use client";
import { usePublicHref } from "@/contexts/public-route-locale";
import { localizeShopError } from "@/i18n/shop/errors";
import { useShopFormats, useShopT } from "@/i18n/shop/client";

import Decimal from "decimal.js";
import Button, { ButtonLink } from "@/components/ui/button";
import shopDialog from "@/components/ui/shop-dialog";
import { useCart } from "@/contexts/cart-context";
import { useProduct } from "@/contexts/product-context";
import { useUserInfo } from "@/contexts/user-info-context";
import {
  addFavoriteProduct,
  deleteFavoriteProduct,
  existsFavoriteProduct,
} from "@/services/favorite-products";
import { DetailProduct, ProductSku } from "@/types/product";
import { HeartIcon } from "@heroicons/react/24/outline";
import { HeartIcon as SolidHeartIcon } from "@heroicons/react/24/solid";
import clsx from "clsx";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import styles from "./styles.module.css";
import ProductGallery from "./product-gallery";
import useSkus from "./useSkus";
import ProductFlashOffer, { useProductFlashOffer } from "./flash-offer";
import { parseFlashBuyQuery } from "@/modules/flash-sale/inline-purchase";
import { LaunchCountdown } from "@/app/(shop)/(home)/product-launch-section";
import type { PublicLaunch } from "@/modules/product-launch/read";
import { launchT } from "@/i18n/product-launch/messages";
import { useLocale } from "next-intl";
import { readNativePurchase } from "@/services/customization-purchase";
import type { InlineNativeQuote } from "@pod/features/native-product-preview/InlineNativePurchaseContext";
import NativePersonalizationSkeleton, {
  NativePurchaseActionSkeleton,
} from "@pod/features/native-product-preview/NativePersonalizationSkeleton";
import nativeFormStyles from "@pod/features/(front)/styles.module.css";
import { nativePurchaseFavoriteButtonProps } from "@pod/features/native-product-preview/purchase-action-style";
import { nativeGallerySlides } from "./native-gallery-slides";
import CustomizeForm from "./customize-form";

const NativeProductPreview = dynamic(
  () => import("@pod/features/native-product-preview/NativeProductPreview"),
  {
    ssr: false,
    loading: () => <NativePersonalizationSkeleton />,
  },
);
type NativeView = Awaited<ReturnType<typeof readNativePurchase>>;

export default function ProductContent({
  nativeRequired = false,
  nativeAvailable = false,
  launch = null,
  launchReceivedAt,
  onLaunchRefresh,
}: {
  nativeRequired?: boolean;
  nativeAvailable?: boolean;
  launch?: PublicLaunch | null;
  launchReceivedAt?: number;
  onLaunchRefresh?: () => void;
} = {}) {
  const t = useShopT();
  const locale = useLocale(),
    lt = launchT(locale);
  const launchRouter = useRouter();
  const refreshLaunch = useCallback(() => {
    if (onLaunchRefresh) onLaunchRefresh();
    else launchRouter.refresh();
  }, [onLaunchRefresh, launchRouter]);
  const launchBlocked =
    !!launch && (launch.status === "paused" || launch.startsAt > launch.serverNow);
  const [receivedAt] = useState(() => Date.now());
  const localize = usePublicHref();
  const { price } = useShopFormats();
  const { product } = useProduct();
  const viewer = useUserInfo();
  const query = useSearchParams();
  const hint = parseFlashBuyQuery(query);
  const selection = useSkus(product.skus, hint.skuId, query.toString());
  const sku = selection.activeSku;
  const favorite = useFavoriteToggle(sku);
  const skuKey = sku ? product.id + ":" + sku.id + ":" + (sku.attributeRevision ?? 1) : "";
  const [nativeView, setNativeView] = useState<{ key: string; data: NativeView }>();
  const [actionTarget, setActionTarget] = useState<HTMLDivElement | null>(null);
  const [simplePreviewTarget, setSimplePreviewTarget] = useState<HTMLDivElement | null>(null);
  const maxQuantity = sku
    ? Math.max(0, Math.min(sku.stocks, sku.limits && sku.limits > 0 ? sku.limits : sku.stocks))
    : 0;
  const quantity = 1;
  const [estimateState, setEstimate] = useState({ key: "", value: 0 });
  const [quoteState, setQuote] = useState<{ key: string; value: InlineNativeQuote | null }>({
    key: "",
    value: null,
  });
  useEffect(() => {
    if (!nativeRequired || !nativeAvailable || launchBlocked || !sku?.id) return;
    let active = true;
    void readNativePurchase(product.id, sku.id)
      .then((data) => {
        if (!active) return;
        setNativeView((previous) => {
          // Preserve a same-variant draft across price/focus refreshes when the
          // actual published design has not changed.
          if (
            previous?.key === skuKey &&
            previous.data?.offer.kind === "native" &&
            data?.offer.kind === "native" &&
            previous.data.offer.data.designRevision === data.offer.data.designRevision &&
            previous.data.offer.data.revision === data.offer.data.revision
          ) {
            return {
              key: skuKey,
              data: {
                ...previous.data,
                checkout: data.checkout,
                checkoutReason: data.checkoutReason,
              },
            };
          }
          return { key: skuKey, data };
        });
      })
      .catch(() => {
        if (active) setNativeView({ key: skuKey, data: null });
      });
    return () => {
      active = false;
    };
  }, [
    nativeRequired,
    nativeAvailable,
    launchBlocked,
    product.id,
    sku?.id,
    skuKey,
    launchReceivedAt,
  ]);
  const native =
    nativeRequired && nativeAvailable && !launchBlocked && nativeView?.key === skuKey
      ? nativeView.data
      : undefined;
  const rich = native?.offer.kind === "native" ? native.offer.data : undefined;
  const simple = native?.offer.kind === "simple" ? native.offer.projection : undefined;
  const designKey = skuKey + ":" + (rich?.designRevision ?? simple?.designRevision ?? "");
  const previewSelection = useRef<{ key: string; id: string | null }>({ key: "", id: null });
  const onPreviewSelection = useCallback(
    (id: string | null) => {
      previewSelection.current = { key: designKey, id };
    },
    [designKey],
  );
  const getPreviewSelection = useCallback(
    () => (previewSelection.current.key === designKey ? previewSelection.current.id : null),
    [designKey],
  );
  const estimatedFee = estimateState.key === designKey ? estimateState.value : 0;
  const quoteKey = designKey + ":" + quantity;
  const quote = quoteState.key === quoteKey ? quoteState.value : null;
  const onEstimate = useCallback(
    (value: number) => {
      setEstimate((previous) =>
        previous.key === designKey && previous.value === value
          ? previous
          : { key: designKey, value },
      );
    },
    [designKey],
  );
  const onQuote = useCallback(
    (value: InlineNativeQuote | null) => {
      setQuote((previous) =>
        previous.key === quoteKey && previous.value === value ? previous : { key: quoteKey, value },
      );
    },
    [quoteKey],
  );
  const skuId = sku?.id;
  const live = useMemo(
    () =>
      rich && skuId
        ? nativeGallerySlides(rich, skuId)
        : simple
          ? [
              {
                id: "custom-design",
                label: simple.title,
                slide: (
                  <div
                    ref={setSimplePreviewTarget}
                    className="grid size-full place-items-center overflow-auto"
                  />
                ),
                thumbnail: (
                  <span className="text-xs text-[var(--color-text-secondary)]">
                    {t("shop.customPreview")}
                  </span>
                ),
              },
            ]
          : [],
    [rich, simple, skuId, t],
  );

  const flash = useProductFlashOffer(product.id, sku, !nativeRequired && !launchBlocked);
  const activeFlash =
    !nativeRequired && !launchBlocked && (flash.status === "active" || flash.status === "soldOut")
      ? flash.offer
      : undefined;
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
          <ButtonLink href={localize("/search?onlyAvailable=1")}>
            {t("shop.availableProducts")}
          </ButtonLink>
        </div>
      </>
    );
  const fullName = [product.name, sku.name].join(" ");
  const effectivePrice = activeFlash?.price ?? sku.price;
  const comparison = activeFlash ? sku.price : sku.originalPrice;
  const originalPrice =
    comparison && new Decimal(comparison).gt(effectivePrice) ? comparison : undefined;
  return (
    <>
      <ProductGallery
        key={designKey}
        pictures={sku.gallery.length ? sku.gallery : [sku.pictureUrl]}
        live={live}
        order={rich?.galleryOrder}
        hiddenPictures={rich?.hiddenCatalogImages}
        onPreviewSelection={onPreviewSelection}
      />
      <div className="shop-panel min-w-0 p-6">
        <h1 className={"shop-heading"}>{product.name}</h1>
        {!!product.description && (
          <p className={"mt-2 text-[var(--color-text-muted)]"}>{product.description}</p>
        )}
        <div className={"py-3"}>
          <span className={"text-primary shop-price text-2xl"}>{price(effectivePrice)}</span>
          {originalPrice && (
            <del className="ms-2 text-[var(--color-text-muted)]">{price(originalPrice)}</del>
          )}
        </div>
        <div className={"border-primary mt-3 border-t-1"} />
        <ProductSkus {...selection} />
        {launch && launchBlocked && (
          <aside
            className="mt-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-4"
            data-launch-gate
            role="status"
          >
            <strong className="text-primary">
              {launch.status === "paused" ? lt("paused") : lt("upcoming")}
            </strong>
            {launch.status === "scheduled" && (
              <p className="mt-2 flex flex-wrap items-center justify-between gap-3">
                <span>
                  {lt("time")}: {new Date(launch.startsAt).toLocaleString(locale)}
                </span>
                <LaunchCountdown
                  startsAt={launch.startsAt}
                  serverNow={launch.serverNow}
                  receivedAt={launchReceivedAt ?? receivedAt}
                  onExpire={refreshLaunch}
                />
              </p>
            )}
          </aside>
        )}
        {!nativeRequired && !launchBlocked && <ProductFlashOffer state={flash} />}
        {nativeRequired && nativeAvailable && !launchBlocked && native === undefined && (
          <div className="mt-5">
            <NativePersonalizationSkeleton label={t("shop.livePurchaseLoading")} />
          </div>
        )}
        {rich && (
          <NativeProductPreview
            key={designKey}
            data={rich}
            skuId={sku.id}
            attributeRevision={sku.attributeRevision}
            checkout={!!native?.checkout}
            inline={{
              actionTarget,
              favorite: <FavoriteButton favorite={favorite} compact />,
              productId: product.id,
              skuId: sku.id,
              revision: rich.designRevision,
              quantity,
              basePrice: effectivePrice,
              quote,
              canBuy: maxQuantity > 0,
              checkoutReason: native?.checkoutReason,
              estimate: estimatedFee,
              signinHref: viewer?.id
                ? undefined
                : "/auth/signin?callback=" +
                  encodeURIComponent(
                    localize(`/products/${product.slug ?? product.id}/buy?sku=${sku.id}`),
                  ),
              onEstimate,
              onQuote,
              getPreviewSelection,
            }}
          />
        )}
        {simple && (
          <CustomizeForm
            key={designKey}
            projection={simple}
            productId={product.id}
            skuId={sku.id}
            stock={sku.stocks}
            checkout={false}
            inlinePreviewTarget={simplePreviewTarget}
          />
        )}
        <SelectedInfo
          name={fullName}
          amount={effectivePrice}
          originalPrice={originalPrice}
          quantity={nativeRequired ? quantity : 1}
          customFee={rich ? (quote?.feePerUnit ?? String(estimatedFee)) : undefined}
          authoritativeTotal={quote?.total}
        />
        <div className={"mt-2.5 mb-5 flex flex-wrap gap-2.5"}>
          {launchBlocked ? (
            <Button disabled className="!h-[54] !w-[300] !text-base max-w-full">
              {launch?.status === "paused" ? lt("paused") : lt("blocked")}
            </Button>
          ) : nativeRequired ? (
            <div
              ref={setActionTarget}
              className={`contents ${nativeFormStyles.PurchaseActionSink}`}
              data-native-purchase-action
            >
              {rich || (nativeAvailable && native === undefined) ? (
                <NativePurchaseActionSkeleton label={t("shop.livePurchaseLoading")} />
              ) : (
                <Button disabled className="!h-[54] !w-[300] !text-base">
                  {t("shop.addCart")}
                </Button>
              )}
            </div>
          ) : (
            <AddToCartButton
              product={product}
              name={fullName}
              sku={sku}
              flash={activeFlash}
              flashReceivedAt={flash.receivedAt}
              flashLoading={!flash.ready}
              flashBlocked={
                flash.status === "soldOut" ||
                flash.status === "upcoming" ||
                flash.status === "revision"
              }
            />
          )}
          {!rich && <FavoriteButton favorite={favorite} />}
        </div>
        {nativeRequired && nativeAvailable && native === null && (
          <p role="alert" className="mb-5 text-sm text-[var(--color-error)]">
            {t("shop.customUnavailableMessage")}
          </p>
        )}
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
                  "enabled:hover:text-primary enabled:hover:border-[var(--color-primary)] disabled:cursor-not-allowed disabled:border-[var(--color-border)] disabled:text-[var(--control-disabled-text)]",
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
      <p role="status" className="mt-2 text-sm text-[var(--color-text-secondary)] empty:hidden">
        {notice}
      </p>
    </div>
  );
}

function SelectedInfo({
  name,
  amount,
  originalPrice,
  quantity = 1,
  customFee,
  authoritativeTotal,
}: {
  name?: string;
  amount?: string;
  originalPrice?: string;
  quantity?: number;
  customFee?: string;
  authoritativeTotal?: string;
}) {
  const t = useShopT();
  const { price } = useShopFormats();
  return (
    <div className={"shop-soft-panel my-6 p-6"}>
      <div className={"flex justify-between gap-2 text-[var(--color-text-secondary)]"}>
        <span>{name}</span>
        <span
          data-selected-unit-price
          className="shrink-0 flex flex-wrap justify-end items-baseline gap-x-2"
        >
          <span>{price(amount)}</span>
          {originalPrice && (
            <del className="text-sm text-[var(--color-text-muted)]">{price(originalPrice)}</del>
          )}
        </span>
      </div>
      {customFee && new Decimal(customFee).gt(0) && (
        <div className="mt-2 flex justify-between gap-2 text-[var(--color-text-secondary)]">
          <span>{t("shop.customizationFee")}</span>
          <span>{price(new Decimal(customFee).mul(quantity).toFixed(2))}</span>
        </div>
      )}
      <div className={"text-primary shop-price mt-4 text-2xl"}>
        {t("shop.selectedTotal")}
        {price(
          authoritativeTotal ??
            new Decimal(amount ?? 0)
              .plus(customFee ?? 0)
              .mul(quantity)
              .toFixed(2),
        )}
      </div>
    </div>
  );
}

function AddToCartButton({
  product,
  name,
  sku,
  flash,
  flashReceivedAt,
  flashLoading = false,
  flashBlocked = false,
}: {
  product: DetailProduct;
  name: string;
  sku: ProductSku;
  flash?: import("@/modules/flash-sale/read").FlashOffer;
  flashReceivedAt?: number;
  flashLoading?: boolean;
  flashBlocked?: boolean;
}) {
  const t = useShopT();
  const locale = useLocale();
  const router = useRouter();
  const { addToCart } = useCart();
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      disabled={sku.stocks <= 0 || flashLoading || flashBlocked}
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
              price: flash?.price ?? sku.price,
              flashItemId: flash?.id ?? null,
              flashUnitPrice: flash?.price ?? null,
              flashTiming:
                flash && flashReceivedAt
                  ? {
                      endsAt: flash.endsAt,
                      serverNow: flash.serverNow,
                      receivedAt: flashReceivedAt,
                    }
                  : undefined,
              ordinaryPrice: flash ? sku.price : undefined,
              pictureUrl: sku.pictureUrl,
              quantity: 1,
              checked: true,
              limits: sku.limits,
              stocks: sku.stocks,
            });
            router.push(`/cart/success/${encodeURIComponent(name)}`);
          } catch (e) {
            if (e instanceof Error) {
              shopDialog.alert(localizeShopError(t, e.message, locale));
            }
          }
        });
      }}
    >
      {sku.stocks > 0 ? t("shop.addCart") : t("shop.skuOut")}
    </Button>
  );
}

function useFavoriteToggle(sku: ProductSku | undefined) {
  const { product } = useProduct();
  const userId = useUserInfo()?.id;
  const hasLogin = !!userId;
  const identity = product.id + ":" + (userId ?? "");
  const [selection, setSelection] = useState({ identity: "", liked: false, animate: false });
  const liked = selection.identity === identity && selection.liked;
  const animate = selection.identity === identity && selection.animate;
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!product.id || !userId) return;
    let active = true;
    startTransition(async () => {
      const exists = await existsFavoriteProduct(product.id);
      if (active) setSelection({ identity, liked: exists, animate: false });
    });
    return () => {
      active = false;
    };
  }, [product.id, userId, identity]);

  const router = useRouter();
  const pathname = usePathname();

  function toggleLiked() {
    if (!hasLogin) {
      router.push(`/auth/signin?callback=${encodeURIComponent(pathname)}`);
      return;
    }
    if (!sku) return;
    startTransition(async () => {
      const res = liked
        ? await deleteFavoriteProduct(product.id)
        : await addFavoriteProduct(sku.id);
      if (res.ok) setSelection({ identity, liked: !liked, animate: true });
      else shopDialog.alert(res.error);
    });
  }
  return { liked, animate, isPending, toggleLiked };
}

function FavoriteButton({
  favorite,
  compact = false,
}: {
  favorite: ReturnType<typeof useFavoriteToggle>;
  compact?: boolean;
}) {
  const t = useShopT();
  const { liked, animate, isPending, toggleLiked } = favorite;
  return (
    <Button
      gray
      outlined
      aria-pressed={liked}
      disabled={isPending}
      {...(compact
        ? nativePurchaseFavoriteButtonProps
        : { className: "!h-[54] !w-[142] !text-base" })}
      aria-label={compact ? t("shop.like") : undefined}
      title={compact ? t("shop.like") : undefined}
      data-native-favorite={compact ? "" : undefined}
      onClick={toggleLiked}
    >
      {liked ? (
        <>
          <SolidHeartIcon className={clsx("w-5.5 text-[var(--color-error)]", !compact && "me-1")} />
          {animate && (
            <SolidHeartIcon
              className={clsx(
                "w-[60] text-[var(--color-error)]",
                !compact && "me-1",
                styles.animation,
              )}
            />
          )}
        </>
      ) : (
        <HeartIcon className={clsx("w-5.5", !compact && "me-1")} />
      )}
      {!compact && t("shop.like")}
    </Button>
  );
}
