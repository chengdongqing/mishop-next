import { getShopT } from "@/i18n/shop/server";
import UserLayout from "@/components/ui/user-layout";
import { countStats, getUserInfo } from "@/services/users";
import { ChevronRightIcon } from "@heroicons/react/16/solid";
import { Metadata } from "next";
import Image from "next/image";
import UserAvatar from "@/components/ui/user-avatar";
import Link from "next/link";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getShopT())("shopHome.accountCenter") };
}

export default async function UserCenterPage() {
  const title = (await getShopT())("shopHome.accountCenter");
  return (
    <UserLayout label={title}>
      <UserInfo />
      <CountInfo />
    </UserLayout>
  );
}

async function UserInfo() {
  const t = await getShopT();
  const userInfo = (await getUserInfo())!;

  return (
    <div
      data-user-center-profile
      className="border-primary flex items-center justify-between border-b-1 pt-6 pb-[40px]"
    >
      <div data-user-center-identity className="flex min-w-0 items-center">
        <UserAvatar
          src={userInfo.avatarUrl}
          alt={t("shopHome.userAvatar")}
          size={160}
          className="border-primary size-[160px] border p-1"
        />
        <div className="ms-5 min-w-0">
          <h3 className={"text-2xl text-[var(--color-text-secondary)]"}>
            {userInfo.name ?? userInfo.phone}
          </h3>
          <div className={"mb-2.5 text-[var(--color-text-secondary)]"}>{t(currentPeriod())}</div>
          <Link target={"_blank"} href={"/account/profile"} className={"text-primary text-xs"}>
            {t("shopHome.editPersonalInfo")}
            {">"}
          </Link>
        </div>
      </div>
      <div
        data-user-center-security
        className="flex min-w-0 flex-col gap-y-1.5 text-[var(--color-text-muted)]"
      >
        <div>
          <span>{t("shopHome.security")}</span>
          <span className={"text-[var(--color-success)]"}>{t("shopHome.high")}</span>
        </div>
        <div>
          <span>{t("shopHome.linkedPhone")}</span>
          <span>{userInfo.phone || t("shopHome.unbound")}</span>
        </div>
        <div>
          <span>{t("shopHome.linkedEmail")}</span>
          <span>{userInfo.email ?? "--"}</span>
        </div>
      </div>
    </div>
  );
}

async function CountInfo() {
  const t = await getShopT();
  const { pendingPaymentCount, pendingDeliveryCount, pendingReviewCount, favoriteCount } =
    await countStats();

  return (
    <div data-user-center-stats className="mt-[60px] grid grid-cols-2 gap-y-[60px]">
      <CountItem
        iconUrl={"https://s01.mifile.cn/i/user/portal-icon-1.png"}
        title={t("shopHome.pendingPayment")}
        value={pendingPaymentCount}
        linkUrl={"/orders?status=pending_payment"}
      />
      <CountItem
        iconUrl={"https://s01.mifile.cn/i/user/portal-icon-2.png"}
        title={t("shopHome.pendingDelivery")}
        value={pendingDeliveryCount}
        linkUrl={"/orders?status=pending_delivery"}
      />
      <CountItem
        iconUrl={"https://s01.mifile.cn/i/user/portal-icon-3.png"}
        title={t("shopHome.pendingReview")}
        value={pendingReviewCount}
        linkUrl={"/orders/reviews"}
      />
      <CountItem
        iconUrl={"https://s01.mifile.cn/i/user/portal-icon-4.png"}
        title={t("shopHome.favorites")}
        value={favoriteCount}
        linkUrl={"/user/favorites"}
      />
    </div>
  );
}

async function CountItem({
  iconUrl,
  title,
  value,
  linkUrl,
}: {
  iconUrl: string;
  title: string;
  value: number;
  linkUrl: string;
}) {
  const t = await getShopT();
  return (
    <div data-user-center-stat className="flex min-w-0 items-center gap-x-5">
      <Image src={iconUrl} alt={""} width={100} height={100} unoptimized />
      <div className={"text-[var(--color-text-muted)]"}>
        <h4 className={"mb-1 text-lg"}>
          {title}：<span className={"text-primary"}>{value}</span>
        </h4>
        <Link href={linkUrl} className={"hover:text-primary flex duration-200"}>
          {t("shopHome.viewTitle", { title })}
          <ChevronRightIcon className={"w-5"} />
        </Link>
      </div>
    </div>
  );
}

function currentPeriod() {
  const hours = new Date().getHours();
  const periods = [
    "shopHome.morningEarly",
    "shopHome.morning",
    "shopHome.afternoon",
    "shopHome.evening",
  ] as const;
  return periods[Math.floor(hours / 6)];
}
