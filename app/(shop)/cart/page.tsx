import { Metadata } from "next";
import Cart from "./cart";

export const metadata: Metadata = {
  title: "购物车-小米商城",
};

export default async function CartPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  const { checkout } = await searchParams;
  return (
    <>
      {checkout === "changed" && (
        <p role="alert" className="py-3 text-center text-primary">
          已选商品已变化，请检查库存、限购数量和勾选状态后重新结算。
        </p>
      )}
      <Cart />
    </>
  );
}
