"use client";

import { useRouter } from "next/navigation";
import { useRouteLoading } from "@/components/ui/pagination/route-loading";
import { AdminSubmitSearch } from "./search-icon";

export function useCollectionNavigation() {
  const router = useRouter();
  const loading = useRouteLoading();
  return (href: string) => {
    const navigate = () => router.push(href, { scroll: false });
    if (loading) loading.start(navigate);
    else navigate();
  };
}

export function CollectionSearch({
  query,
  placeholder,
  label = placeholder,
  maxLength,
  href,
}: {
  query: string;
  placeholder: string;
  label?: string;
  maxLength: number;
  href: (keyword: string) => string;
}) {
  const navigate = useCollectionNavigation();
  return (
    <AdminSubmitSearch
      key={query}
      allowClear
      className="w-full min-w-0 max-w-[300px]"
      name="q"
      autoComplete="off"
      defaultValue={query}
      placeholder={placeholder}
      aria-label={label}
      maxLength={maxLength}
      onSearch={(keyword) => navigate(href(keyword))}
    />
  );
}
