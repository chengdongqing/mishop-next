"use client";

import { useEffect, useState } from "react";

/** Brief success confirmation; failures remain visible until dismissed or retried. */
export const SETTINGS_SUCCESS_DURATION = 3000;

export function useSettingsFeedback<T extends string>() {
  const [result, setResult] = useState<T | null>(null);
  useEffect(() => {
    if (result !== "saved") return;
    const timer = setTimeout(() => setResult(null), SETTINGS_SUCCESS_DURATION);
    return () => clearTimeout(timer);
  }, [result]);
  return [result, setResult] as const;
}
