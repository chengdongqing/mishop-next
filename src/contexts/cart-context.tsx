"use client";

import toast from "@/components/ui/toast";
import { createCartStore } from "@/modules/cart/client";
import { cartKey } from "@/modules/cart/storage";
import * as cartService from "@/services/cart";
import {
  createContext,
  type PropsWithChildren,
  use,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { cartSummary } from "@/modules/cart/state";
import { CartError, cartIdentityPending } from "@/modules/cart/rules";
import { useUserInfo, useUserInfoStatus } from "./user-info-context";

type CartStore = ReturnType<typeof createCartStore>;
type CartContext = ReturnType<CartStore["getSnapshot"]> & CartStore["actions"];
const CartContext = createContext<CartContext | null>(null);

const unresolved = async (): Promise<void> => {
  throw new CartError(cartIdentityPending);
};
const unresolvedSnapshot = { ...cartSummary([]), isLoading: true, isSaving: false };
const pendingCart: CartContext = {
  ...unresolvedSnapshot,
  reloadCart: unresolved,
  refreshQuotes: unresolved,
  acceptPrice: unresolved,
  addToCart: unresolved,
  addGuestCustomization: unresolved,
  removeFromCart: unresolved,
  modifyCount: unresolved,
  setChecked: unresolved,
  setAllChecked: unresolved,
  removeSelected: unresolved,
};
const subscribePending = () => () => {};
const getPendingSnapshot = () => unresolvedSnapshot;

function newSessionCart(loggedIn: boolean) {
  return createCartStore(
    loggedIn,
    cartService,
    () => window.localStorage,
    (message) => toast.warning(message),
  );
}

export function CartProvider({ children }: PropsWithChildren) {
  const user = useUserInfo();
  const status = useUserInfoStatus();
  const identity =
    status === "guest" ? "guest" : status === "authenticated" && user ? `user:${user.id}` : null;
  const [session, setSession] = useState<{ identity: string; store: CartStore } | null>(() =>
    identity === null ? null : { identity, store: newSessionCart(identity !== "guest") },
  );

  // Keep the provider and homepage children at one stable React position.
  // While identity is rechecked (focus, etc.) the previous cart is not exposed or
  // subscribed. When identity returns unchanged, reuse its initialized store.
  // A genuine user/guest change creates a new store before children are rendered.
  if (identity !== null && session?.identity !== identity)
    setSession({ identity, store: newSessionCart(identity !== "guest") });
  const store = identity !== null && session?.identity === identity ? session.store : null;
  const snapshot = useSyncExternalStore(
    store?.subscribe ?? subscribePending,
    store?.getSnapshot ?? getPendingSnapshot,
    store?.getServerSnapshot ?? getPendingSnapshot,
  );

  useEffect(() => {
    if (identity !== "guest" || !store) return;
    function refresh(event: StorageEvent) {
      if (event.key === cartKey || event.key === null) void store!.actions.reloadCart();
    }
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [identity, store]);

  return (
    <CartContext value={store ? { ...snapshot, ...store.actions } : pendingCart}>
      {children}
    </CartContext>
  );
}

export function useCart() {
  const ctx = use(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
