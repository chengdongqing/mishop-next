"use client";
import { useLocale } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import type { DetailProduct } from "@/types/product";
import { ProductProvider } from "@/contexts/product-context";
import { useUserInfo, useUserInfoStatus } from "@/contexts/user-info-context";
import { useShopT } from "@/i18n/shop/client";
import { readPublicPurchase } from "@/services/products";
import ProductContent from "./product-content";
import ProductGallery from "./product-gallery";
import ParticleIntro from "@/components/graphics/particle-assembly/ParticleIntro";
import { PublicLink } from "@/contexts/public-route-locale";
type Offer = NonNullable<Awaited<ReturnType<typeof readPublicPurchase>>>;
type State = {
  status: "pending" | "ready" | "removed" | "failed";
  offer?: Offer;
  receivedAt?: number;
};
export default function PurchaseIsland({ introduction }: { introduction: DetailProduct }) {
  const t = useShopT();
  const locale = useLocale();
  const identity = useUserInfoStatus();
  const user = useUserInfo();
  const confirmedIdentity =
    identity === "guest"
      ? "guest"
      : identity === "authenticated" && user
        ? `user:${user.id}`
        : null;
  const [lastIdentity, setLastIdentity] = useState<string | null>(confirmedIdentity);
  if (confirmedIdentity !== null && confirmedIdentity !== lastIdentity)
    setLastIdentity(confirmedIdentity);
  // The OS file picker restores focus while an image is being selected. The
  // auth provider temporarily reports pending; keep existing inputs mounted
  // across this recheck, but reset their drafts if the actual account changes.
  const activeIdentity = confirmedIdentity ?? lastIdentity;
  const [state, setState] = useState<State>({ status: "pending" });
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [mediaPending, setMediaPending] = useState(true);
  const mediaDone = useCallback(() => setMediaPending(false), []);
  const refreshLaunch = useCallback(() => setAttempt((n) => n + 1), []);
  useEffect(() => {
    let disposed = false,
      seq = 0;
    const refresh = () => {
      const generation = ++seq;
      setRefreshing(true);
      void readPublicPurchase(introduction.id, locale)
        .then((offer) => {
          if (disposed || generation !== seq) return;
          setState(
            offer ? { status: "ready", offer, receivedAt: Date.now() } : { status: "removed" },
          );
          setRefreshing(false);
        })
        .catch(() => {
          if (disposed || generation !== seq) return;
          setState({ status: "failed" });
          setRefreshing(false);
        });
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      disposed = true;
      window.removeEventListener("focus", refresh);
    };
  }, [introduction.id, attempt, locale]);
  if (state.status === "ready" && state.offer && activeIdentity !== null) {
    const { product, nativeAvailable, nativeRequired } = state.offer;
    // A price/stock refresh keeps selection; a changed actual attribute revision resets selection.
    const revision = product.skus
      .map((sku) => sku.id + ":" + String(sku.attributeRevision ?? 1))
      .join(",");
    return (
      <>
        <ParticleIntro key={introduction.id} onDone={mediaDone} />
        <ProductProvider product={product}>
          <div className="contents" inert={refreshing} aria-busy={refreshing}>
            <ProductContent
              key={revision + ":" + activeIdentity}
              nativeAvailable={nativeAvailable}
              launch={state.offer.launch}
              launchReceivedAt={state.receivedAt}
              onLaunchRefresh={refreshLaunch}
              nativeRequired={nativeRequired}
              mediaPending={mediaPending}
            />
          </div>
        </ProductProvider>
      </>
    );
  }
  return (
    <>
      <ParticleIntro key={introduction.id} onDone={mediaDone} />
      <ProductGallery
        pictures={[introduction.pictureUrl]}
        loading={
          state.status === "pending" || (state.status === "ready" && activeIdentity === null)
        }
        mediaPending={mediaPending}
      />
      <div className="shop-panel min-w-0 p-6">
        <h1 className="shop-heading">{introduction.name}</h1>
        <p className="mt-2 text-[var(--color-text-muted)]">{introduction.description}</p>
        {state.status === "removed" ? (
          <div role="status" className="my-6">
            {t("shop.productRemoved")}
            <PublicLink className="block text-primary mt-3" href="/search?onlyAvailable=1">
              {t("shop.availableProducts")}
            </PublicLink>
          </div>
        ) : state.status === "failed" ? (
          <div role="alert" className="my-6">
            {t("shop.livePurchaseUnavailable")}
            <button
              type="button"
              className="text-primary cursor-pointer ms-3"
              onClick={() => {
                setState({ status: "pending" });
                setAttempt((n) => n + 1);
              }}
            >
              {t("shop.livePurchaseRetry")}
            </button>
          </div>
        ) : (
          <div role="status" aria-busy="true" className="mt-6 space-y-4">
            <span className="sr-only">{t("shop.livePurchaseLoading")}</span>
            <div className="h-7 w-32 rounded bg-[var(--color-bg-secondary)] animate-pulse" />
            <div className="h-14 rounded bg-[var(--color-bg-secondary)] animate-pulse" />
            <div className="h-24 rounded bg-[var(--color-bg-secondary)] animate-pulse" />
            <div className="h-12 w-72 rounded bg-[var(--color-bg-secondary)] animate-pulse" />
          </div>
        )}
      </div>
    </>
  );
}
