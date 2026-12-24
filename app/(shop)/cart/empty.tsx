import { ButtonLink } from "@/components/ui/button";
import { useUserInfo } from "@/contexts/user-info-context";
import useAuthCallback from "@/hooks/useAuthCallback";
import Image from "next/image";

export default function EmptyCart() {
  const callback = useAuthCallback();
  const hasLogin = !!useUserInfo();

  return (
    <div className={"m-[65_0_130] flex items-center"}>
      <div className={"w-[558] pl-[124]"}>
        <Image
          unoptimized
          src={"https://cdn.cnbj1.fds.api.mi-img.com/staticsfile/cart/cart-empty.png"}
          alt={""}
          width={359}
          height={273}
          draggable={false}
        />
      </div>
      <div className={"text-[var(--color-text-secondary)]"}>
        <h2 className={"text-[36px] font-bold"}>您的购物车还是空的！</h2>
        {!hasLogin && <p className={"text-xl"}>登录后将显示您之前加入的商品</p>}
        <div className={"mt-5 flex gap-x-2.5"}>
          {!hasLogin && (
            <ButtonLink href={`/auth/signin${callback}`} size="large" className="w-[172px] text-sm">
              立即登录
            </ButtonLink>
          )}
          <ButtonLink
            href="/search"
            size="large"
            className="w-[172px] text-sm"
            outlined={!hasLogin}
          >
            马上去购物
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
