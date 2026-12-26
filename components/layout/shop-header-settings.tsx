import clsx from "clsx";
import ShopLanguageDialog from "./shop-language-dialog";
import ShopAppearanceSwitch from "./shop-appearance-switch";

/** Identical storefront controls and ordering; only foreground/background
 * contrast differs between the dark navigation bar and normal headers. */
export default function ShopHeaderSettings({ topBar = false }: { topBar?: boolean }) {
  const className = clsx("shop-header-setting", topBar && "shop-topbar-setting");
  return (
    <>
      <li className={className}>
        <ShopLanguageDialog />
      </li>
      <li className={className}>
        <ShopAppearanceSwitch />
      </li>
    </>
  );
}
