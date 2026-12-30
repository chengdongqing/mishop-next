"use client";
import { useEffect, useState } from "react";
import {
  defaultCodePreferences,
  readCodePreferences,
  saveCodePreferences,
  type DynamicCodePreferences,
} from "./dynamic-code-preferences";
/** Account-local preferences; no session credentials or global app theme updates. */
export function useDynamicCodePreferences(adminUserId?: number) {
  const [stored, setStored] = useState<{ owner?: number; preferences: DynamicCodePreferences }>({
    preferences: defaultCodePreferences,
  });
  const preferences = stored.owner === adminUserId ? stored.preferences : defaultCodePreferences;
  useEffect(() => {
    let next = defaultCodePreferences;
    try {
      next = readCodePreferences(window.localStorage, adminUserId);
    } catch {
      /* inaccessible browser storage */
    }
    setStored({ owner: adminUserId, preferences: next });
  }, [adminUserId]);
  const update = (patch: Partial<DynamicCodePreferences>) => {
    const next = { ...preferences, ...patch };
    setStored({ owner: adminUserId, preferences: next });
    try {
      saveCodePreferences(window.localStorage, adminUserId, next);
    } catch {
      /* ephemeral fallback */
    }
  };
  return { preferences, update };
}
