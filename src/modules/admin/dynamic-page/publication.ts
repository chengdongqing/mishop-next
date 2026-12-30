import "server-only";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { DynamicPagePayload } from "./contracts";
import { verifyDynamicArtifactWithTheme } from "./artifact-validation";
export async function readDynamicAssets() {
  return JSON.parse(
    await readFile(resolve("scripts/dist/dynamic-page-editor/assets.json"), "utf8"),
  ) as { runtime: string; theme: string };
}
export async function verifyDynamicArtifact(payload: DynamicPagePayload) {
  try {
    return await verifyDynamicArtifactWithTheme(payload, (await readDynamicAssets()).theme);
  } catch {
    return false;
  }
}
