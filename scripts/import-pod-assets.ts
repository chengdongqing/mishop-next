/** Explicitly provision authorized local POD raster assets, never download URLs.
 * Dry-run is default; writes are content-addressed and --apply only. */
import { lstat, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { applyPodAssetImport, planPodAssetImport } from "@/modules/pod/asset-bridge";

const { values } = parseArgs({
  options: {
    manifest: { type: "string" },
    root: { type: "string" },
    out: { type: "string" },
    apply: { type: "boolean" },
  },
});
try {
  if (!values.manifest || !values.root)
    throw new Error(
      "参数：--manifest <来源到本地文件.json> --root <授权资源绝对目录> [--apply --out <新映射.json>]",
    );
  const stat = await lstat(values.manifest);
  if (!stat.isFile() || stat.size > 1024 * 1024) throw new Error("资源清单无效或超过 1MB");
  const plan = await planPodAssetImport(
    JSON.parse(await readFile(values.manifest, "utf8")),
    values.root,
  );
  console.log(
    `预检通过：${Object.keys(plan.assets).length} 条映射，${plan.files.length} 个唯一授权静态图片，${plan.totalBytes} 字节。`,
  );
  if (values.apply) {
    if (!values.out) throw new Error("--apply 必须提供尚未存在的 --out 映射文件");
    try {
      await lstat(values.out);
      throw new Error("映射文件已存在，拒绝覆盖");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    const result = await applyPodAssetImport(plan, resolve("public"));
    await writeFile(values.out, JSON.stringify(plan.assets, null, 2) + "\n", {
      flag: "wx",
      mode: 0o600,
    });
    console.log(
      `本地资源：新增 ${result.created}，复用 ${result.reused}；映射已写入。未访问外部网站、未更改数据库或插件状态。`,
    );
  } else console.log("仅预检，未写入文件。需要保存时使用 --apply --out <新映射文件>。");
} catch (error) {
  console.error(error instanceof Error ? error.message : "授权资源导入失败");
  process.exitCode = 1;
}
