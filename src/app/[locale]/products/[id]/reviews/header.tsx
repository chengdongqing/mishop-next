"use client";

import { useShopT } from "@/i18n/shop/client";
import Checkbox from "@/components/ui/checkbox";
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
      <div className={"shop-panel p-6"}>
        <h2 className={"shop-heading font-semibold text-[var(--color-text-primary)]"}>
          {t("shop.whatPeopleThink")}
        </h2>
        <ul className={"mt-5 flex flex-wrap gap-2.5"}>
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

      <div className={"flex min-w-0 flex-wrap items-center justify-between gap-3 px-1"}>
        <h2
          className={
            "text-[var(--shop-section-size)] font-semibold text-[var(--color-text-primary)]"
          }
        >
          {t("shop.popularReviews")}
        </h2>
        <Checkbox
          checked={onlyWithPhotos === "1"}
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
        className="shop-option flex min-h-10 cursor-pointer flex-wrap items-center justify-center gap-1 border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2 text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:border-[var(--action-text)] hover:text-[var(--action-text)]"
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
