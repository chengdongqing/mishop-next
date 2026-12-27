"use client";

import { useEffect, useState, useRef } from "react";

export default function FlashCountdown({
  durationSeconds = 0,
  appearance = "home",
  dayLabel,
  onExpire,
}: {
  durationSeconds?: number;
  appearance?: "home" | "product";
  dayLabel?: string;
  onExpire?: () => void;
}) {
  const callback = useRef(onExpire);
  useEffect(() => {
    callback.current = onExpire;
  }, [onExpire]);
  const [remaining, setRemaining] = useState(durationSeconds);
  useEffect(() => {
    const deadline = Date.now() + durationSeconds * 1000;
    let timer: ReturnType<typeof setInterval> | undefined;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds && timer !== undefined) {
        clearInterval(timer);
        timer = undefined;
        callback.current?.();
      }
    };
    tick();
    if (durationSeconds > 0) timer = setInterval(tick, 1000);
    return () => {
      if (timer !== undefined) clearInterval(timer);
    };
  }, [durationSeconds]);

  const days = appearance === "product" ? Math.floor(remaining / 86400) : 0;
  const hours =
    appearance === "product"
      ? Math.floor((remaining % 86400) / 3600)
      : Math.floor(remaining / 3600);
  const parts = [hours, Math.floor((remaining % 3600) / 60), remaining % 60].map((value) =>
    String(value).padStart(2, "0"),
  );
  const compact = appearance === "product";
  const numberClass = compact
    ? "inline-flex h-8 min-w-[31px] items-center justify-center rounded-[7px] px-[5px] [background:color-mix(in_srgb,var(--action-text)_13%,var(--color-bg))] text-[17px] font-[650]"
    : "grid h-[43px] min-w-10 place-items-center rounded-[7px] bg-[#45403d] text-[22px] font-semibold text-white";
  const separatorClass = compact
    ? "text-[14px] text-[var(--action-text)]"
    : "text-[20px] text-[var(--color-text-secondary)]";
  return (
    <div
      className={
        compact
          ? "flex items-center gap-1 tabular-nums text-[var(--action-text)]"
          : "flex items-center gap-1.5 tabular-nums"
      }
      dir="ltr"
      aria-label={(days ? days + " " + (dayLabel ?? "d") + " " : "") + parts.join(":")}
      role="timer"
      aria-live="off"
    >
      {days > 0 && (
        <span className={numberClass + " me-0.5 gap-1"}>
          {days}
          <small className="text-[10px] font-medium">{dayLabel ?? "d"}</small>
        </span>
      )}
      <span className={numberClass}>{parts[0]}</span>
      <b className={separatorClass} aria-hidden>
        :
      </b>
      <span className={numberClass}>{parts[1]}</span>
      <b className={separatorClass} aria-hidden>
        :
      </b>
      <span className={numberClass}>{parts[2]}</span>
    </div>
  );
}
