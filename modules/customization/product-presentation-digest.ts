import { createHash } from "node:crypto";
import type { NativeProductPresentation } from "./product-presentation-model";
/** Deterministic published configuration identity accessible to transaction guard. */
export function presentationDigest(value: NativeProductPresentation) {
  const normalize = (x: unknown): unknown =>
    Array.isArray(x)
      ? x.map(normalize)
      : x && typeof x === "object"
        ? Object.fromEntries(
            Object.entries(x)
              .filter(([, v]) => v !== undefined)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([k, v]) => [k, normalize(v)]),
          )
        : x;
  return createHash("sha256")
    .update(JSON.stringify(normalize(value)))
    .digest("hex");
}
export type NativeOrderPublication = {
  revision: number;
  sourceArtifactDigest: string;
  presentationDigest: string;
};
export function parseNativeOrderPublication(raw: unknown): NativeOrderPublication | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  if (
    Object.keys(value).sort().join(",") !== "presentationDigest,revision,sourceArtifactDigest" ||
    typeof value.revision !== "number" ||
    !Number.isSafeInteger(value.revision) ||
    value.revision <= 0 ||
    typeof value.sourceArtifactDigest !== "string" ||
    !/^[a-f0-9]{64}$/.test(value.sourceArtifactDigest) ||
    typeof value.presentationDigest !== "string" ||
    !/^[a-f0-9]{64}$/.test(value.presentationDigest)
  )
    return null;
  return {
    revision: value.revision,
    sourceArtifactDigest: value.sourceArtifactDigest,
    presentationDigest: value.presentationDigest,
  };
}
