import { ArrowTopRightOnSquareIcon } from "@heroicons/react/24/outline";
import AccountMenu from "./account-menu";
import LanguagePicker from "@/components/ui/language-picker";
import { getAdminT } from "@/i18n/admin/server";
import { getLocale } from "next-intl/server";
import { localeDirection, parseLocale } from "@/i18n/locales";
import { AdminAppearanceSwitch } from "@/components/layout/admin-appearance";
import type { PropsWithChildren } from "react";
import Link from "next/link";
import Image from "next/image";
import { currentUserId } from "@/modules/auth/session";
import { getDatabase } from "@/infrastructure/database";
import { adminReaders, users, roleMembers, adminRoles } from "@/lib/schema";
import { eq } from "drizzle-orm";
import { forbidden } from "next/navigation";
import AdminNavigation from "./navigation";
import { AdminLayout as SharedAdminLayout } from "@/components/admin/workspace";

export default async function AdminLayout({ children }: PropsWithChildren) {
  const [t, rawLocale] = await Promise.all([getAdminT(), getLocale()]);
  const locale = parseLocale(rawLocale);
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
    <SharedAdminLayout
      className="storefront"
      lang={locale}
      dir={localeDirection(locale)}
      skipLabel={t("common.skip")}
      header={
        <>
          <Link href="/admin" className="flex items-center gap-3 text-lg font-semibold">
            <Image
              src="/logo.png"
              alt={t("brand.logo")}
              width={36}
              height={36}
              unoptimized
              loading="eager"
            />
            {t("brand.shop")}{" "}
            <span className="text-xs font-normal text-neutral-500">{t("brand.workspace")}</span>
          </Link>
          <div className="flex items-center gap-4">
            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center gap-1.5 text-sm text-neutral-600 hover:text-neutral-900 hover:underline"
            >
              {t("header.visitStore")}{" "}
              <ArrowTopRightOnSquareIcon aria-hidden className="size-4 text-neutral-500" />
            </Link>
            <div className="flex items-center gap-1">
              <LanguagePicker admin />
              <AdminAppearanceSwitch />
            </div>
            {permission && (
              <>
                <span aria-hidden className="h-6 w-px bg-neutral-200" />
                <AccountMenu
                  name={permission.name || t("header.admin") + " #" + userId}
                  avatar={permission.avatar}
                  position={
                    permission.system
                      ? t("header.owner")
                      : roles.map((r) => r.name).join(" · ") || t("header.customRole")
                  }
                />
              </>
            )}
          </div>
        </>
      }
      navigation={
        <AdminNavigation
          permissions={
            permission && {
              ...permission,
              fulfillment: permission.reviewReturns || permission.receiveReturns,
            }
          }
        />
      }
      footerTitle={t("brand.tagline")}
      footerDetails={<>© {new Date().getFullYear()} mi.com</>}
    >
      {children}
    </SharedAdminLayout>
  );
}
