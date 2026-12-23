import PageState from "@/components/layout/page-state";
import Link from "next/link";
export default function ShopNotFound() {
  return (
    <PageState title="未找到内容" description="该链接已失效，或商品已下架。">
      <Link href="/search" className="text-primary">
        查看全部商品
      </Link>
    </PageState>
  );
}
