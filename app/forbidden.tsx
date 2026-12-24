import Link from "next/link";
import { ShieldExclamationIcon } from "@heroicons/react/24/outline";

export default function Forbidden() {
  return (
    <main
      className="storefront min-h-screen bg-[#f6f7f9] flex items-center justify-center px-6 py-12"
      lang="zh-CN"
    >
      <section className="w-full max-w-[440px] rounded-2xl border border-neutral-200 bg-white p-9 text-center shadow-sm">
        <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-orange-50">
          <ShieldExclamationIcon className="size-8 text-[#ae4200]" aria-hidden="true" />
        </div>
        <p className="mt-5 text-xs font-semibold tracking-widest text-neutral-500">
          403 · ACCESS DENIED
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-neutral-900">没有访问权限</h1>
        <p className="mt-3 text-sm leading-6 text-neutral-600">
          当前账号没有访问此功能的权限。如需使用商城管理功能，请联系系统管理员。
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/"
            className="rounded-lg border border-neutral-300 px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50"
          >
            返回商城
          </Link>
          <Link
            href="/account"
            className="rounded-lg bg-[#ff6700] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#e85d00]"
          >
            我的账户
          </Link>
        </div>
      </section>
    </main>
  );
}
