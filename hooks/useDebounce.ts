import useLatest from "@/hooks/useLatest";
import { useCallback, useEffect, useRef } from "react";

export default function useDebounce(fn: (...args: unknown[]) => void, interval = 200) {
  const fnRef = useLatest(fn);
  const timeoutId = useRef<NodeJS.Timeout>(undefined);
  useEffect(() => () => clearTimeout(timeoutId.current), [interval]);

  return useCallback(
    (...args: unknown[]) => {
      clearTimeout(timeoutId.current);
      timeoutId.current = setTimeout(() => {
        fnRef.current(...args);
      }, interval);
    },
    [fnRef, interval],
  );
}
