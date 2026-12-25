import { getShopT } from "@/i18n/shop/server";
interface Props {
  positiveCount: number;
  positiveRate: number;
}

export default async function SatisfactionLevel({ positiveCount, positiveRate }: Props) {
  const t = await getShopT();
  return (
    <div className={"bg-[var(--color-bg)] p-[22_30_40]"}>
      <div>
        <span className={"text-primary text-[60px]"}>{positiveCount}</span>
        <span className={"text-sm text-[var(--color-text-secondary)]"}>
          {t("shop.satisfiedCount")}
        </span>
      </div>
      <div className={"mt-2.5 h-[22] bg-[#f1f2f6]"}>
        <div
          className={
            "h-full w-1/3 overflow-hidden bg-[var(--color-success)] text-center text-xs leading-[22px] text-white"
          }
        >
          {t("shop.satisfaction")}
          {positiveRate}%
        </div>
      </div>
    </div>
  );
}
