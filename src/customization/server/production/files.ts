import { constants } from "node:fs";
import { lstat, realpath, open, link, unlink, mkdir } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { randomBytes } from "node:crypto";

export async function trustedDirectory(path: string) {
  if (!isAbsolute(path) || !(await lstat(path)).isDirectory() || (await realpath(path)) !== path)
    throw Error("untrusted production directory");
  return path;
}
export async function boundedRead(path: string, max: number) {
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size < 1 || stat.size > max)
      throw Error("invalid production file size");
    const bytes = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset !== stat.size) throw Error("production file changed");
    return bytes.subarray(0, offset);
  } finally {
    await handle.close();
  }
}
export async function readJson(path: string, max = 16 * 1024 * 1024): Promise<unknown> {
  return JSON.parse((await boundedRead(path, max)).toString("utf8"));
}
/** Complete file + exclusive atomic link. Duplicate content is harmless; changed content never overwrites. */
export async function writeImmutable(
  directory: string,
  name: string,
  bytes: Buffer,
  max = 100 * 1024 * 1024,
) {
  if (
    !/^[a-zA-Z0-9._-]+$/.test(name) ||
    name.startsWith(".") ||
    bytes.length < 1 ||
    bytes.length > max
  )
    throw Error("invalid production file");
  await trustedDirectory(directory);
  const final = join(directory, name),
    temp = join(directory, ".tmp-" + randomBytes(16).toString("hex"));
  try {
    const handle = await open(temp, "wx", 0o600);
    try {
      await handle.writeFile(bytes);
      await handle.sync();
    } finally {
      await handle.close();
    }
    try {
      await link(temp, final);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      if (!bytes.equals(await boundedRead(final, max)))
        throw Error("immutable production content mismatch");
    }
  } finally {
    await unlink(temp).catch(() => {});
  }
  return final;
}
export async function ensureDirectory(root: string, name: string) {
  if (!/^[a-zA-Z0-9-]+$/.test(name)) throw Error("invalid directory name");
  await trustedDirectory(root);
  const path = join(root, name);
  try {
    await mkdir(path, { mode: 0o700 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  return trustedDirectory(path);
}
export async function optionalJson(path: string, max?: number) {
  try {
    return await readJson(path, max);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}
