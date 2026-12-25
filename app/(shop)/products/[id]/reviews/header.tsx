"use client";

import { useShopT } from "@/i18n/shop/client";
import Checkbox from "@/components/ui/checkbox";
import clsx from "clsx";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

interface Props {
  ratingsMap: Record<number, number>;
  all: number;
}

export default function Header({ ratingsMap, all }: Props) {
  const t = useShopT();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const category = searchParams.get("rating");
  const currentCategory = category ? Number(category) : undefined;
  const onlyWithPhotos = searchParams.get("onlyWithPhotos");

  function handleSearch(field: string, value: number | undefined) {
    const params = new URLSearchParams(searchParams);
    if (value) {
      params.set(field, value.toString());
    } else {
      params.delete(field);
    }
    router.replace(`${pathname}?${params.toString()}`);
  }

  return (
    <>
      <div className={"bg-[var(--color-bg)] p-[40]"}>
        <h2 className={"text-lg text-[var(--color-text-muted)]"}>{t("shop.whatPeopleThink")}</h2>
        <ul className={"mt-3.5 flex gap-x-6"}>
          {categories.map((category) => (
            <CategoryItem
              key={category.label}
              label={t(category.label)}
              value={category.value ? (ratingsMap[category.value] ?? 0) : all}
              isActive={category.value === currentCategory}
              onClick={() => handleSearch("rating", category.value)}
            />
          ))}
        </ul>
      </div>

      <div className={"mt-[30] flex w-[792] items-center justify-between"}>
        <h2 className={"text-[22px] text-[var(--color-text-secondary)]"}>
          {t("shop.popularReviews")}
        </h2>
        <Checkbox
          checked={onlyWithPhotos ? Boolean(Number(onlyWithPhotos)) : false}
          onChange={(value) => handleSearch("onlyWithPhotos", value ? 1 : 0)}
        >
          <span className={"text-[var(--color-text-secondary)]"}>{t("shop.photosOnly")}</span>
        </Checkbox>
      </div>
    </>
  );
}

function CategoryItem({
  label,
  value,
  isActive,
  onClick,
}: {
  label: string;
  value: number;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={isActive}
        className={clsx(
          "h-[44] w-[170] cursor-pointer border-1 text-center leading-[44px] duration-200",
          isActive
            ? "border-[var(--action-bg)] bg-[var(--action-bg)] text-white"
            : "bg-primary border-primary text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-secondary)]",
        )}
        onClick={onClick}
      >
        {label}（{value}）
      </button>
    </li>
  );
}

const categories = [
  {
    label: "shop.all" as const,
    value: undefined,
  },
  {
    label: "shop.verySatisfied" as const,
    value: 5,
  },
  {
    label: "shop.quiteSatisfied" as const,
    value: 4,
  },
  {
    label: "shop.rating3" as const,
    value: 3,
  },
  {
    label: "shop.rating1" as const,
    value: 2,
  },
  {
    label: "shop.veryDisappointed" as const,
    value: 1,
  },
];
