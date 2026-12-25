import ShopLanguageDialog from "./shop-language-dialog";
import ShopAppearanceSwitch from "./shop-appearance-switch";
import UserNavs from "./user-navs";
import MiLogo from "@/components/ui/mi-logo";
import { ReactNode } from "react";

export default function MiniHeader({ title, extra }: { title: ReactNode; extra?: ReactNode }) {
  return (
    <header className={"border-b-2 border-[var(--color-primary)]"}>
      <div className={"w-primary flex h-[100] items-center justify-between"}>
        <div className={"flex items-center"}>
          <div className={"w-[93]"}>
            <MiLogo size={48} />
          </div>
          <h2 className={"text-[28px] text-[var(--color-text-primary)]"}>{title}</h2>
          {!!extra && <p className={"mt-3 ms-4 text-xs text-[var(--color-text-muted)]"}>{extra}</p>}
        </div>

        <ul className={"flex items-center text-xs"}>
          <li>
            <ShopAppearanceSwitch />
          </li>
          <li className="ms-1">
            <ShopLanguageDialog />
          </li>
          <UserNavs isCartHeader />
        </ul>
      </div>
    </header>
  );
}
