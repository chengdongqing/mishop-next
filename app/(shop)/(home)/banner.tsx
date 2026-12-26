import { type Banner } from "@/types/banner";
import Image from "next/image";
import { PublicLink as Link } from "@/contexts/public-route-locale";

export default function Banner({ banner }: { banner: Banner }) {
  return (
    <section data-shop-banner className={"w-primary py-4"}>
      <Link href={banner.href} target={banner.target}>
        <Image unoptimized alt={""} width={1226} height={120} src={banner.src} />
      </Link>
    </section>
  );
}
