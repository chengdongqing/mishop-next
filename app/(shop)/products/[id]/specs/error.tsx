"use client";
import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
export default function PresentationError({ error }: { error: Error & { digest?: string } }) {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const fallback = "/products/" + encodeURIComponent(id) + "/buy";
  useEffect(() => {
    console.error("动态商品模板加载失败", error);
    router.replace(fallback);
  }, [error, fallback, router]);
  return (
    <div role="status" className="w-primary py-12 text-center">
      动态详情暂不可用，正在切换到普通商品详情。
      <Link className="ml-3 underline" href={fallback}>
        查看商品
      </Link>
    </div>
  );
}
