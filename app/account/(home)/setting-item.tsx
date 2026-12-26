import { ChevronRightIcon } from "@heroicons/react/16/solid";
import clsx from "clsx";
import Image from "next/image";
import Link from "next/link";

interface Props {
  icon: string;
  label: string;
  value?: string | null;
  href?: string;
  onClick?: () => void;
}

export default function SettingItem({ icon, label, value, href, onClick }: Props) {
  const row = "flex w-full items-center justify-between p-[15_20] text-left text-base";
  const content = (
    <>
      <span className="flex items-center">
        <Image src={icon} alt="" width={30} height={30} unoptimized className="size-[30]" />
        <span className="ms-2.5">{label}</span>
      </span>
      <span className="flex items-center gap-x-2.5">
        {!!value && <span dir="ltr">{value}</span>}
        {(onClick || href) && (
          <ChevronRightIcon aria-hidden="true" className="w-6 text-[silver] rtl:rotate-180" />
        )}
      </span>
    </>
  );
  return (
    <li>
      {href ? (
        <Link href={href} className={clsx(row, "cursor-pointer")}>
          {content}
        </Link>
      ) : onClick ? (
        <button type="button" className={clsx(row, "cursor-pointer")} onClick={onClick}>
          {content}
        </button>
      ) : (
        <div className={row}>{content}</div>
      )}
    </li>
  );
}
