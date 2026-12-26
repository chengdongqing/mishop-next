import { PublicAnchor } from "@/contexts/public-route-locale";
import { getShopT } from "@/i18n/shop/server";
import Image from "next/image";
import Securities from "./securities";

export default async function SiteInfo() {
  const t = await getShopT();
  return (
    <section className={"bg-primary border-t border-[var(--color-border)] py-8"}>
      <div
        className={
          "mx-auto flex w-full max-w-[var(--width-primary)] items-start gap-5 px-4 @container"
        }
      >
        <Image
          src={"/logo.png"}
          alt={t("shopHome.xiaomi")}
          width={192}
          height={192}
          className={"size-14 shrink-0"}
        />
        <div className="min-w-0 flex-1 space-y-3 text-xs leading-relaxed">
          <Navs />
          <Remarks />
          <Securities />
        </div>
      </div>
      <Slogan />
    </section>
  );
}

async function Slogan() {
  const t = await getShopT();
  return (
    <div
      role="img"
      aria-label={t("shopHome.slogan")}
      className={
        'mt-6 h-[19px] w-full bg-[url("https://cdn.cnbj1.fds.api.mi-img.com/staticsfile/global/slogan2020.png")] bg-center bg-no-repeat'
      }
    />
  );
}

async function Remarks() {
  const t = await getShopT();
  return (
    <p className={"text-[var(--color-text-secondary)]"}>
      {t("shopHome.legalFirst")}
      <br />
      {t("shopHome.legalSecond")}
      <br />
      {t("shopHome.legalThird")}
      <br />
      {t("shopHome.legalFourth")}
    </p>
  );
}

async function Navs() {
  const t = await getShopT();
  return (
    <nav>
      <ul className={"flex flex-wrap items-center gap-x-3 gap-y-1.5"}>
        <NavItem title={t("shopHome.homeTitle")} href={"https://www.mi.com/shop"} />
        <NavItem title={t("shopHome.hyperOS")} href={"https://hyperos.mi.com/"} />
        <NavItem title={t("shopHome.mijia")} href={"https://home.mi.com/index.html"} />
        <NavItem title={t("shopHome.duokan")} href={"https://www.duokan.com/"} />
        <NavItem title={t("shopHome.games")} href={"https://game.xiaomi.com/"} />
        <NavItem title={t("shopHome.music")} href={"https://www.mi.com/music"} />
        <NavItem
          title={t("shopHome.enterprise")}
          href={"https://b.mi.com/?client_id=180100031058&amp;masid=17409.0358"}
        />
        <NavItem title={t("shopHome.tmall")} href={"https://xiaomi.tmall.com/"} />
        <NavItem title={t("shopHome.shopPrivacy")} href="/legal/privacy" />
        <NavItem title={t("shopHome.shopTerms")} href="/legal/terms" />
        <NavItem title={t("shopHome.feedback")} href={"https://static.mi.com/feedback/"} />
        <NavItem title={t("shopHome.selectLocation")} />
        <NavItem title={t("shopHome.beijingCourt")} href={"https://www.mi.com/beihu"} />
        <NavItem title={t("shopHome.consumersAssociation")} href={"https://www.cca.org.cn/"} />
        <NavItem title={t("shopHome.beijingConsumers")} href={"https://www.bj315.org/"} />
      </ul>
    </nav>
  );
}

function NavItem({ title, href }: { title: string; href?: string }) {
  return (
    <li>
      <PublicAnchor
        rel={"nofollow"}
        target={"_blank"}
        href={href}
        className={
          "hover:text-primary inline-block rounded-sm text-[var(--color-text-secondary)] transition-colors duration-200"
        }
      >
        {title}
      </PublicAnchor>
    </li>
  );
}
