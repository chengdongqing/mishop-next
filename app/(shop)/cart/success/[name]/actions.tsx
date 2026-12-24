"use client";

import Button, { ButtonLink } from "@/components/ui/button";
import Space from "@/components/ui/space";

import { useRouter } from "next/navigation";

export default function Actions() {
  const router = useRouter();

  return (
    <Space size={14}>
      <Button outlined gray className="w-[182px]" onClick={router.back}>
        返回上一级
      </Button>
      <ButtonLink className="w-[182px]" href="/cart" replace>
        去购物车结算
      </ButtonLink>
    </Space>
  );
}
