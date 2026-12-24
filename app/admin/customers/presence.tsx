"use client";
import { createContext, use, useEffect, useState, useRef, type ReactNode } from "react";
import { refreshCustomerPresence } from "./actions";
import type { CustomerPresence } from "@/modules/admin/customer-presence";
import { dateLabel } from "../orders/presentation";
const PresenceContext = createContext<CustomerPresence[]>([]);
export function CustomerPresenceProvider({
  ids,
  initial,
  children,
}: {
  ids: number[];
  initial: CustomerPresence[];
  children: ReactNode;
}) {
  const [statuses, setStatuses] = useState(initial);
  const [appliedInitial, setAppliedInitial] = useState(initial);
  if (appliedInitial !== initial) {
    setAppliedInitial(initial);
    setStatuses(initial);
  }
  const busy = useRef(false);
  const key = ids.join(",");
  useEffect(() => {
    if (!key) return;
    const requested = key.split(",").map(Number);
    let disposed = false;
    async function update() {
      if (document.visibilityState !== "visible" || busy.current) return;
      busy.current = true;
      try {
        const result = await refreshCustomerPresence(requested);
        if (!disposed) setStatuses(result);
      } catch {
        if (!disposed)
          setStatuses((previous) => previous.map((row) => ({ ...row, state: "unknown" })));
      } finally {
        busy.current = false;
      }
    }
    const timer = setInterval(() => void update(), 10000);
    const onVisibility = () => void update();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      disposed = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [key]);
  return <PresenceContext value={statuses}>{children}</PresenceContext>;
}
export function PresenceBadge({ id }: { id: number }) {
  const status = use(PresenceContext).find((row) => row.id === id);
  const state = status?.state ?? "unknown";
  return (
    <span
      className={
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium whitespace-nowrap " +
        (state === "online"
          ? "bg-emerald-50 text-emerald-700"
          : state === "offline"
            ? "bg-neutral-100 text-neutral-500"
            : "bg-amber-50 text-amber-700")
      }
      title={
        state === "unknown"
          ? "未开启行为分析或暂时无法确认状态"
          : status?.lastSeen
            ? "最近上报：" + dateLabel(new Date(status.lastSeen)) + "（5 分钟内为在线）"
            : "暂无行为上报记录"
      }
    >
      <span
        className={
          "size-2 rounded-full " +
          (state === "online"
            ? "bg-emerald-500"
            : state === "offline"
              ? "bg-neutral-400"
              : "bg-amber-500")
        }
      />
      {state === "online" ? "在线" : state === "offline" ? "离线" : "未知"}
    </span>
  );
}
