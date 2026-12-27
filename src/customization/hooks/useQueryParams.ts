import { useMemo } from "react";
import { useSearchParams } from "next/navigation";

export function useQueryParams<T extends Record<string, string>>() {
  const params = useSearchParams();
  return useMemo(() => Object.fromEntries(params.entries()) as T, [params]);
}
