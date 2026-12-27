"use client";
import { useShopT } from "@/i18n/shop/client";
import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { usePublicHref } from "@/contexts/public-route-locale";
export default function PresentationError({ error }: { error: Error & { digest?: string } }) {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const localize = usePublicHref();
  const fallback = localize("/products/" + encodeURIComponent(id) + "/buy");
  useEffect(() => {
    console.error("动态商品模板加载失败", error);
    router.replace(fallback);
  }, [error, fallback, router]);
  const t = useShopT();
  return (
    <div role="status" className="w-primary py-12 text-center">
      {t("shop.detailUnavailable")}
      <Link className="ms-3 underline" href={fallback}>
        {t("shop.viewProduct")}
      </Link>
    </div>
  );
}
