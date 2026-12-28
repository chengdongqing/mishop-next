"use client";
import { FormInput } from "@/components/ui/form-fields";
import { useShopT } from "@/i18n/shop/client";

import { OrderStatus, OrderStatusMap } from "@/enums/order";
import { orderQuery } from "@/modules/orders/query";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Fragment } from "react";

export default function FilterBar() {
  return (
    <div
      className={
        "z-1 mb-3 flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
      }
    >
      <StatusFilter />
      <SearchBar />
    </div>
  );
}

function StatusFilter() {
  const t = useShopT();
  return (
    <div className="min-w-0 flex-1 overflow-x-auto">
      <div className="flex w-max min-h-[42px] items-center gap-2.5">
        <StatusItem label={t("shop.all")} />
        {Object.keys(OrderStatusMap).map((value) => (
          <Fragment key={value}>
            <Sep />
            <StatusItem
              label={t(`order.status.${value as OrderStatus}`)}
              status={value as OrderStatus}
            />
          </Fragment>
        ))}
      </div>
    </div>
  );
}

function Sep() {
  return <div className={"border-primary h-4 shrink-0 border-e-1"} />;
}

function StatusItem({ label, status }: { label: string; status?: OrderStatus }) {
  const searchParams = useSearchParams();
  const active = orderQuery({ status: searchParams.get("status") ?? undefined }).status;
  const pathname = usePathname();
  const router = useRouter();

  function handleFilter() {
    const params = new URLSearchParams(searchParams);
    if (status) {
      params.set("status", status);
    } else {
      params.delete("status");
    }
    params.delete("page");
    router.replace(`${pathname}?${params.toString()}`);
  }

  return (
    <button
      type="button"
      aria-pressed={status === active}
      className={clsx(
        "shrink-0 cursor-pointer whitespace-nowrap text-sm",
        status === active
          ? "text-primary"
          : "text-[var(--color-text-muted)] duration-200 hover:text-primary",
      )}
      onClick={handleFilter}
    >
      {label}
    </button>
  );
}

function SearchBar() {
  const t = useShopT();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  function formAction(formData: FormData) {
    const params = new URLSearchParams(searchParams);
    const q = formData.get("q1") as string;
    if (q?.trim()) {
      params.set("q1", q);
    } else {
      params.delete("q1");
    }
    params.delete("page");
    router.replace(`${pathname}?${params.toString()}`);
  }

  return (
    <form
      data-shop-search
      data-order-search
      action={formAction}
      className="group flex h-[42px] w-full shrink-0 items-center rounded-[var(--control-radius)] border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-primary)] transition-[border-color,box-shadow] duration-200 hover:border-[var(--control-border)] focus-within:border-[var(--color-focus)] focus-within:shadow-[0_0_0_1px_var(--color-focus)] sm:w-[220px]"
    >
      <FormInput
        variant="borderless"
        aria-label={t("shop.productOrOrder")}
        name={"q1"}
        autoComplete={"off"}
        defaultValue={searchParams.get("q1") as string}
        placeholder={t("shop.enterProductOrder")}
        className="h-full min-w-0 flex-1 rounded-s-[calc(var(--control-radius)-1px)] border-0 bg-transparent px-2.5 text-xs outline-none focus-visible:outline-none placeholder:text-[var(--color-text-muted)]"
      />
      <button
        type="submit"
        aria-label={t("shop.searchOrder")}
        className="flex h-full w-[42px] shrink-0 cursor-pointer items-center justify-center rounded-e-[calc(var(--control-radius)-1px)] border-s border-[var(--color-border)] text-[var(--color-text-secondary)] transition-colors duration-200 group-focus-within:border-[var(--color-focus)] hover:bg-[var(--action-bg)] hover:text-white focus-visible:bg-[var(--color-bg-secondary)] focus-visible:text-[var(--action-text)] focus-visible:outline-none"
      >
        <MagnifyingGlassIcon className="size-5" aria-hidden="true" />
      </button>
    </form>
  );
}
