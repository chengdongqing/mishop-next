"use client";

import { usePathname, useSearchParams } from "next/navigation";

export default function useAuthCallback() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const destination = search ? `${pathname}?${search}` : pathname;
  return destination === "/" ? "" : `?callback=${encodeURIComponent(destination)}`;
}
