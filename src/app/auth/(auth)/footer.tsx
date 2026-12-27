import { getShopT } from "@/i18n/shop/server";
import clsx from "clsx";

export default async function Footer({ className }: { className?: string }) {
  return (
    <footer
      className={clsx(
        "mt-auto px-4 pb-4 pt-2 text-center text-xs leading-relaxed break-words text-[var(--color-text-secondary)]",
        className,
      )}
    >
      {(await getShopT())("shopHome.copyright")} - 京ICP备10046444-
      <a
        href={"https://www.beian.gov.cn/portal/registerSystemInfo?recordcode=11010802020134"}
        target={"_blank"}
        rel={"noopener noreferrer"}
      >
        京公网安备11010802020134号
      </a>
      -京ICP证110507号
    </footer>
  );
}
