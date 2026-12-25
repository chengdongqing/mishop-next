import { getShopT } from "@/i18n/shop/server";
import Image from "next/image";
import Securities from "./securities";

export default async function SiteInfo() {
  const t = await getShopT();
  return (
    <section className={"bg-primary py-[30px]"}>
      <div className={"w-primary flex"}>
        <Image
          src={"/logo.png"}
          alt={t("shopHome.xiaomi")}
          width={192}
          height={192}
          className={"mr-5 h-[56] w-[56]"}
        />
        <div className={"text-xs"}>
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
        'mt-[30px] h-[19px] w-full bg-[url("https://cdn.cnbj1.fds.api.mi-img.com/staticsfile/global/slogan2020.png")] bg-center bg-no-repeat'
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
      <ul className={"flex flex-wrap items-center"}>
        <NavItem title={t("shopHome.homeTitle")} href={"https://www.mi.com/shop"} />
        <Sep />
        <NavItem title={t("shopHome.hyperOS")} href={"https://hyperos.mi.com/"} />
        <Sep />
        <NavItem title={t("shopHome.mijia")} href={"https://home.mi.com/index.html"} />
        <Sep />
        <NavItem title={t("shopHome.duokan")} href={"https://www.duokan.com/"} />
        <Sep />
        <NavItem title={t("shopHome.games")} href={"https://game.xiaomi.com/"} />
        <Sep />
        <NavItem title={t("shopHome.music")} href={"https://www.mi.com/music"} />
        <Sep />
        <NavItem
          title={t("shopHome.enterprise")}
          href={"https://b.mi.com/?client_id=180100031058&amp;masid=17409.0358"}
        />
        <Sep />
        <NavItem title={t("shopHome.tmall")} href={"https://xiaomi.tmall.com/"} />
        <Sep />
        <NavItem title={t("shopHome.groupPrivacy")} href={"https://privacy.mi.com/all/zh_CN/"} />
        <Sep />
        <NavItem
          title={t("shopHome.childPrivacy")}
          href={"https://cdn.cnbj1.fds.api.mi-img.com/mi-mall/f516fe9e2c01.html"}
        />
        <Sep />
        <NavItem
          title={t("shopHome.shopPrivacy")}
          href={"https://m.mi.com/support/module?id=63&amp;headless=1"}
        />
        <Sep />
        <NavItem title={t("shopHome.shopTerms")} href={"https://www.mi.com/aptitude/list?id=62"} />
        <Sep />
        <NavItem title={t("shopHome.feedback")} href={"https://static.mi.com/feedback/"} />
        <Sep />
        <NavItem title={t("shopHome.selectLocation")} />
        <NavItem title={t("shopHome.beijingCourt")} href={"https://www.mi.com/beihu"} />
        <Sep />
        <NavItem title={t("shopHome.consumersAssociation")} href={"https://www.cca.org.cn/"} />
        <Sep />
        <NavItem title={t("shopHome.beijingConsumers")} href={"https://www.bj315.org/"} />
      </ul>
    </nav>
  );
}

function NavItem({ title, href }: { title: string; href?: string }) {
  return (
    <li>
      <a
        rel={"nofollow"}
        target={"_blank"}
        href={href}
        className={"hover:text-primary cursor-pointer text-[var(--color-text-muted)]"}
      >
        {title}
      </a>
    </li>
  );
}

function Sep() {
  return <div className={"mx-1 text-xs text-[var(--color-text-secondary)]"}>|</div>;
}
