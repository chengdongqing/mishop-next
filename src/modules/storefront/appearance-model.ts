export type AppearanceMode = "off" | "on" | "scheduled";
export type StorefrontAppearance = {
  mode: AppearanceMode;
  startsAt: number | null;
  endsAt: number | null;
};

export const normalAppearance: StorefrontAppearance = {
  mode: "off",
  startsAt: null,
  endsAt: null,
};

export function parseAppearance(value: unknown): StorefrontAppearance | null {
  if (!value || typeof value !== "object" || !("mode" in value)) return null;
  if (value.mode === "off" || value.mode === "on") return { ...normalAppearance, mode: value.mode };
  if (value.mode !== "scheduled" || !("startsAt" in value) || !("endsAt" in value)) return null;
  const { startsAt, endsAt } = value;
  if (
    typeof startsAt !== "number" ||
    typeof endsAt !== "number" ||
    !Number.isSafeInteger(startsAt) ||
    !Number.isSafeInteger(endsAt) ||
    startsAt < 0 ||
    endsAt > 253402300799999 ||
    startsAt >= endsAt
  )
    return null;
  return { mode: "scheduled", startsAt, endsAt };
}
export function grayscaleAt(appearance: StorefrontAppearance, now: number) {
  return (
    appearance.mode === "on" ||
    (appearance.mode === "scheduled" &&
      appearance.startsAt !== null &&
      appearance.endsAt !== null &&
      now >= appearance.startsAt &&
      now < appearance.endsAt)
  );
}
export function nextAppearanceBoundary(appearance: StorefrontAppearance, now: number) {
  return appearance.mode === "scheduled"
    ? [appearance.startsAt, appearance.endsAt].find(
        (time): time is number => time !== null && time > now,
      )
    : undefined;
}

/** An expired schedule is equivalent to off; no database mutation is needed. */
export function effectiveAppearance(
  appearance: StorefrontAppearance,
  now: number,
): StorefrontAppearance {
  return appearance.mode === "scheduled" && appearance.endsAt !== null && appearance.endsAt <= now
    ? normalAppearance
    : appearance;
}
export function sameAppearance(a: StorefrontAppearance, b: StorefrontAppearance) {
  return (
    a.mode === b.mode &&
    (a.mode !== "scheduled" || (a.startsAt === b.startsAt && a.endsAt === b.endsAt))
  );
}
