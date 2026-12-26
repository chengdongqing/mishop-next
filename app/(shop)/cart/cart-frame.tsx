import type { ReactNode } from "react";

/** Loaded and pending content share the existing page geometry. */
export function CartFrame({ children }: { children: ReactNode }) {
  return (
    <div className="bg-primary py-[38]">
      <div className="w-primary">{children}</div>
    </div>
  );
}

export function CheckoutFrame({
  children,
  successful = true,
}: {
  children: ReactNode;
  successful?: boolean;
}) {
  return (
    <div className="bg-primary p-[40_0_60]">
      <div
        className={
          successful ? "w-primary shop-panel p-[32px] pb-0" : "w-primary shop-panel p-[32px]"
        }
      >
        {children}
      </div>
    </div>
  );
}
