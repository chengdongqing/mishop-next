import Image from "next/image";
import { PublicLink as Link } from "@/contexts/public-route-locale";

export default function MiLogo({ size = 56 }: { size?: number }) {
  return (
    <Link href={"/"} className={"cursor-pointer"}>
      <Image
        src={"/logo.png"}
        title={"小米官网"}
        alt="小米商城首页"
        unoptimized
        width={size}
        height={size}
        draggable={false}
        loading={"eager"}
        className={"duration-200 active:scale-85"}
        style={{
          width: size,
          height: size,
        }}
      />
    </Link>
  );
}
