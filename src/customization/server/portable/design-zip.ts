import "server-only";
import { createHash } from "node:crypto";
import { unzipSync, zipSync } from "fflate";
import { DomainError } from "@pod/server/domain";

import { maxDesignArchiveBytes } from "@pod/contracts/api/design-archive";
export { maxDesignArchiveBytes };
export const maxDesignAssetBytes = 20 * 1024 * 1024;
const manifestBytes = 16 * 1024 * 1024;
const manifestPath = "manifest.json";
const integrityPath = "manifest.sha256";
const binaryPath = /^assets\/[a-f0-9]{64}$/;
const maxEntries = 512;

export const designDigest = (bytes: Uint8Array | string) =>
  createHash("sha256").update(bytes).digest("hex");

function sizeLimit(name: string) {
  if (name === manifestPath) return manifestBytes;
  if (name === integrityPath) return 64;
  if (binaryPath.test(name)) return maxDesignAssetBytes;
  throw new DomainError("ZIP 包含不支持的文件路径");
}

export function writeDesignZip(manifest: string, assets: ReadonlyMap<string, Uint8Array>) {
  const entries = new Map(assets);
  entries.set(manifestPath, new TextEncoder().encode(manifest));
  entries.set(integrityPath, new TextEncoder().encode(designDigest(manifest)));
  let total = 0;
  for (const [name, bytes] of entries) {
    total += bytes.length;
    if (!bytes.length || bytes.length > sizeLimit(name)) throw new DomainError("ZIP 文件大小无效");
  }
  if (entries.size > maxEntries || total > maxDesignArchiveBytes)
    throw new DomainError("设计资源数量或大小超限");
  // Assets are already encoded. Only accept stored entries in this portable format.
  const zip = zipSync(Object.fromEntries(entries), { level: 0 });
  if (zip.length > maxDesignArchiveBytes) throw new DomainError("设计包大小超限");
  return new Uint8Array(zip);
}

export function readDesignZip(bytes: Uint8Array) {
  if (!bytes.length || bytes.length > maxDesignArchiveBytes)
    throw new DomainError("设计包大小无效");
  const paths = new Set<string>();
  let total = 0;
  try {
    const entries = unzipSync(bytes, {
      filter({ name, size, originalSize, compression }) {
        total += size;
        if (
          paths.has(name) ||
          paths.size >= maxEntries ||
          compression !== 0 ||
          size !== originalSize ||
          !size ||
          size > sizeLimit(name) ||
          total > maxDesignArchiveBytes
        )
          throw new DomainError("设计包包含重复、压缩或超限条目");
        paths.add(name);
        return true;
      },
    });
    const { [manifestPath]: manifest, [integrityPath]: integrity, ...assets } = entries;
    if (!manifest || !integrity || new TextDecoder().decode(integrity) !== designDigest(manifest))
      throw new DomainError("设计清单校验失败");
    return {
      manifest: new TextDecoder("utf-8", { fatal: true }).decode(manifest),
      assets: new Map(Object.entries(assets)),
    };
  } catch (error) {
    if (error instanceof DomainError) throw error;
    throw new DomainError("无法读取设计 ZIP");
  }
}
