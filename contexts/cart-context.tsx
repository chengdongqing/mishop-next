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
import { useUserInfo } from "./user-info-context";

type CartStore = ReturnType<typeof createCartStore>;
type CartContext = ReturnType<CartStore["getSnapshot"]> & CartStore["actions"];
const CartContext = createContext<CartContext | null>(null);

export function CartProvider({ children }: PropsWithChildren) {
  const user = useUserInfo();
  return (
    <SessionCart key={user?.id ?? "guest"} loggedIn={!!user}>
      {children}
    </SessionCart>
  );
}

function SessionCart({ children, loggedIn }: PropsWithChildren<{ loggedIn: boolean }>) {
  const [store] = useState(() =>
    createCartStore(
      loggedIn,
      cartService,
      () => window.localStorage,
      (message) => toast.warning(message),
    ),
  );
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );
  useEffect(() => {
    if (loggedIn) return;
    function refresh(event: StorageEvent) {
      if (event.key === cartKey || event.key === null) void store.actions.reloadCart();
    }
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [loggedIn, store]);
  return <CartContext value={{ ...snapshot, ...store.actions }}>{children}</CartContext>;
}

export function useCart() {
  const ctx = use(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
