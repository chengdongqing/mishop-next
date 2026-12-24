import { ArrowTopRightOnSquareIcon } from "@heroicons/react/24/outline";
import { version } from "@/package.json";
import AccountMenu from "./account-menu";
import type { PropsWithChildren } from "react";
import Link from "next/link";
import Image from "next/image";
import { currentUserId } from "@/modules/auth/session";
import { getDatabase } from "@/infrastructure/database";
import { adminReaders, users, roleMembers, adminRoles } from "@/lib/schema";
import { eq } from "drizzle-orm";
import { forbidden } from "next/navigation";
import AdminNavigation from "./navigation";

export default async function AdminLayout({ children }: PropsWithChildren) {
  const userId = await currentUserId();
  const [permission] = userId
    ? await getDatabase()
        .select({
          name: users.name,
          avatar: users.avatarUrl,
          system: adminReaders.canManageAdministrators,
          overview: adminReaders.canReadOverview,
          catalog: adminReaders.canReadCatalog,
          orders: adminReaders.canReadOrders,
          reviewReturns: adminReaders.canReviewReturns,
          receiveReturns: adminReaders.canReceiveReturns,
          videos: adminReaders.canManageVideos,
          reviews: adminReaders.canManageReviews,
          customers: adminReaders.canReadCustomers,
          content: adminReaders.canManageContent,
        })
        .from(adminReaders)
        .innerJoin(users, eq(users.id, adminReaders.userId))
        .where(eq(adminReaders.userId, userId))
    : [];
  if (userId && !permission) forbidden();
  const roles =
    userId && permission && !permission.system
      ? await getDatabase()
          .select({ name: adminRoles.name })
          .from(roleMembers)
          .innerJoin(adminRoles, eq(adminRoles.id, roleMembers.roleId))
          .where(eq(roleMembers.userId, userId))
          .orderBy(adminRoles.id)
      : [];
  return (
    <div lang="zh-CN" dir="ltr" className="storefront flex min-h-screen flex-col !bg-[#f6f7f9]">
      <a href="#admin-main" className="skip-link">
        跳到主要内容
      </a>
      <header className="border-b border-neutral-200 bg-white">
        <div className="w-primary flex h-16 items-center justify-between px-6">
          <Link href="/admin" className="flex items-center gap-3 text-lg font-semibold">
            <Image src="/logo.png" alt="小米" width={36} height={36} unoptimized loading="eager" />
            小米商城 <span className="text-xs font-normal text-neutral-500">运营工作台</span>
          </Link>
          <div className="flex items-center gap-4">
            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center gap-1.5 text-sm text-neutral-600 hover:text-neutral-900 hover:underline"
            >
              访问商城 <ArrowTopRightOnSquareIcon aria-hidden className="size-4 text-neutral-500" />
            </Link>
            {permission && (
              <>
                <span aria-hidden className="h-6 w-px bg-neutral-200" />
                <AccountMenu
                  name={permission.name || "管理员 #" + userId}
                  avatar={permission.avatar}
                  position={
                    permission.system
                      ? "系统所有者"
                      : roles.map((r) => r.name).join(" · ") || "自定义岗位"
                  }
                />
              </>
            )}
          </div>
        </div>
      </header>
      <div className="w-primary grid flex-1 grid-cols-[200px_minmax(0,1fr)]">
        <aside className="border-r border-neutral-200 bg-white px-4 py-8">
          <p className="mb-4 px-3 text-xs font-semibold tracking-wider text-neutral-500">
            工作空间
          </p>
          <AdminNavigation
            permissions={
              permission && {
                ...permission,
                fulfillment: permission.reviewReturns || permission.receiveReturns,
              }
            }
          />
        </aside>
        <main id="admin-main" tabIndex={-1} className="min-w-0 px-7 py-8">
          {children}
        </main>
      </div>
      <footer className="border-t border-neutral-200 bg-white text-xs text-neutral-500">
        <div className="w-primary space-y-1.5 py-5 text-center">
          <p className="text-sm font-medium text-neutral-600">小米为发烧而生</p>
          <p>
            © {new Date().getFullYear()} mishop-next · v{version}
            {process.env.NODE_ENV === "development" && " · 开发环境"}
          </p>
        </div>
      </footer>
    </div>
  );
}
