import { getShopT } from "@/i18n/shop/server";
import RecommendProducts from "@/components/ui/recommend-products";
import Space from "@/components/ui/space";
import Image from "next/image";
import Actions from "./actions";
import { decodeCartProductName } from "@/modules/cart/route-name";

export default async function AddToCartSuccessPage({
  params,
}: {
  params: Promise<{ name: string }>;
}) {
  const t = await getShopT();
  const { name } = await params;

  return (
    <div className={"bg-primary"}>
      <div className={"w-primary pb-[38]"}>
        <div
          className={"border-primary mb-[50] flex items-center justify-between border-b-1 py-[38]"}
        >
          <Space>
            <Image
              unoptimized
              src={"https://c1.mifile.cn/f/i/17/static/success.png"}
              className={"h-[64] w-[64]"}
              alt={""}
              width={64}
              height={64}
            />
            <div className={"ms-4"}>
              <div
                className={"text-[24px] text-[rgb(66,66,66)] dark:text-[var(--color-text-primary)]"}
              >
                {t("shop.addSuccess")}
              </div>
              <div
                className={"text-sm text-[rgb(117,117,117)] dark:text-[var(--color-text-muted)]"}
              >
                {decodeCartProductName(name)}
              </div>
            </div>
          </Space>
          <Actions />
        </div>

        <RecommendProducts title={t("shop.alsoBought")} type={"grid"} />
      </div>
    </div>
  );
}
