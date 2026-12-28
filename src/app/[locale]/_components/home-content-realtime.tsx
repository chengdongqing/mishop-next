"use client";

import { useCallback, useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useRealtimeInvalidation } from "@/hooks/use-realtime-invalidation";

// Keep the published RSC layout current without navigating away from the
// existing page. React merges the refreshed tree, preserving client state/scroll.
export default function HomeContentRealtime() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const request = useRef<{ promise: Promise<void>; finish: () => void } | null>(null);

  const refresh = useCallback(() => {
    if (request.current) return request.current.promise;
    let resolve!: () => void;
    const promise = new Promise<void>((done) => {
      resolve = done;
    });
    const finish = () => {
      clearTimeout(timeout);
      request.current = null;
      resolve();
    };
    // A failed navigation must not leave the resource permanently in flight.
    const timeout = window.setTimeout(finish, 30000);
    request.current = { promise, finish };
    try {
      startTransition(() => router.refresh());
    } catch (error) {
      finish();
      throw error;
    }
    return promise;
  }, [router]);

  useEffect(() => {
    if (!pending) request.current?.finish();
  }, [pending]);
  useEffect(() => () => request.current?.finish(), []);

  useRealtimeInvalidation("storefront", refresh, {
    initial: false,
    fallbackMs: 60000,
    connectedMs: 300000,
  });
  return null;
}
