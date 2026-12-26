"use client";

import { useEffect, useState, useRef } from "react";
import styles from "./flash-sale-preview.module.css";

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
  return (
    <div
      className={appearance === "product" ? styles.productTimer : styles.timer}
      dir="ltr"
      aria-label={(days ? days + " " + (dayLabel ?? "d") + " " : "") + parts.join(":")}
      role="timer"
      aria-live="off"
    >
      {days > 0 && (
        <span className={styles.timerDays}>
          {days}
          <small>{dayLabel ?? "d"}</small>
        </span>
      )}
      <span>{parts[0]}</span>
      <b aria-hidden>:</b>
      <span>{parts[1]}</span>
      <b aria-hidden>:</b>
      <span>{parts[2]}</span>
    </div>
  );
}
