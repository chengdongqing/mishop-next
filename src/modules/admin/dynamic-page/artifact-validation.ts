import { allowedDynamicSnapshotMedia } from "./media-policy";
import type { DynamicPagePayload } from "./contracts";
import { compileDynamicSource } from "../../../../scripts/dynamic-page-editor/compile-source";
/** Shared offline/server verification. Never executes authored code. */
export async function verifyDynamicArtifactWithTheme(payload: DynamicPagePayload, theme: string) {
  const artifact = payload.artifact;
  if (
    !artifact ||
    !artifact.html.trim() ||
    artifact.html.length > 100000 ||
    !allowedDynamicSnapshotMedia(artifact.html) ||
    /<\s*(?:script|iframe|object|embed|base|meta|link|template)\b|\bon[a-z]+\s*=|javascript\s*:/i.test(
      artifact.html,
    )
  )
    return false;
  try {
    const rebuilt = await compileDynamicSource({ ...payload, theme });
    return (
      rebuilt.js === artifact.js &&
      rebuilt.css === artifact.css &&
      (payload.format !== "html" || rebuilt.html === artifact.html)
    );
  } catch {
    return false;
  }
}
