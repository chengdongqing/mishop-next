import ShopHeaderSettings from "./shop-header-settings";
import UserNavs from "./user-navs";
import MiLogo from "@/components/ui/mi-logo";
import { ReactNode } from "react";

export default function MiniHeader({
  title,
  extra,
  sticky = true,
}: {
  title: ReactNode;
  extra?: ReactNode;
  sticky?: boolean;
}) {
  return (
    <header
      data-shop-mini-header
      data-shop-header-scroll-away={sticky ? undefined : ""}
      className={"border-b-2 border-[var(--color-primary)]"}
    >
      <div
        className={
          "w-primary flex h-[var(--shop-mini-header-height,100px)] items-center justify-between"
        }
      >
        <div className={"flex items-center"}>
          <div className={"w-[93]"}>
            <MiLogo size={48} />
          </div>
          <h2 className={"text-[28px] text-[var(--color-text-primary)]"}>{title}</h2>
          {!!extra && <p className={"mt-3 ms-4 text-xs text-[var(--color-text-muted)]"}>{extra}</p>}
        </div>

        <ul className={"flex items-center text-xs"}>
          <ShopHeaderSettings />
          <UserNavs isCartHeader />
        </ul>
      </div>
    </header>
  );
}
