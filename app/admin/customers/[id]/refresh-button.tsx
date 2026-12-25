"use client";
import { useAdminT } from "@/i18n/admin/client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { ArrowPathIcon } from "@heroicons/react/24/outline";
import Button from "@/components/ui/button";

export default function CustomerDetailRefresh() {
  const t = useAdminT();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [animating, setAnimating] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const busy = pending || animating;
  return (
    <Button
      type="button"
      outlined
      gray
      size="small"
      aria-busy={busy}
      aria-disabled={busy}
      className="w-[108px] shrink-0 gap-1.5 rounded-md px-2"
      onClick={() => {
        if (busy) return;
        setAnimating(true);
        timer.current = setTimeout(() => setAnimating(false), 600);
        startTransition(() => router.refresh());
      }}
    >
      <ArrowPathIcon
        aria-hidden="true"
        className={
          "size-4 shrink-0 " +
          (busy ? "animate-spin [animation-duration:600ms] motion-reduce:animate-none" : "")
        }
      />
      {t("catalog.refresh")}
    </Button>
  );
}
