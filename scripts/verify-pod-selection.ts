/** Offline host-side verification; never creates cart or order records. */
import { readFile, stat } from "node:fs/promises";
import { parseArgs } from "node:util";
import { verifyNativeHandoff } from "../src/modules/pod/runtime-handoff";
const { values } = parseArgs({
  options: {
    artifact: { type: "string" },
    handoff: { type: "string" },
    "public-key": { type: "string" },
    issuer: { type: "string" },
    audience: { type: "string" },
    revision: { type: "string" },
    "campaign-id": { type: "string" },
    "pod-product-id": { type: "string" },
    "pod-sku-id": { type: "string" },
    "host-product-id": { type: "string" },
    "host-sku-id": { type: "string" },
  },
});
async function bounded(path: string | undefined, max: number) {
  if (!path) throw Error("缺少输入文件");
  const info = await stat(path);
  if (!info.isFile() || info.size > max) throw Error("输入文件无效");
  return readFile(path, "utf8");
}
try {
  if (!values.issuer || !values.audience || !values.revision) throw Error("缺少固定信任和绑定配置");
  const artifact = JSON.parse(await bounded(values.artifact, 16 * 1024 * 1024));
  const handoff = JSON.parse(await bounded(values.handoff, 120_000));
  const result = verifyNativeHandoff(
    handoff,
    artifact,
    {
      campaignId: Number(values["campaign-id"]),
      podProductId: Number(values["pod-product-id"]),
      designRevision: values.revision,
      ...(values["pod-sku-id"] ? { podSkuId: Number(values["pod-sku-id"]) } : {}),
      hostProductId: Number(values["host-product-id"]),
      hostSkuId: Number(values["host-sku-id"]),
    },
    {
      publicKeyPem: await bounded(values["public-key"], 16_384),
      issuer: values.issuer,
      audience: values.audience,
      now: Math.floor(Date.now() / 1000),
    },
  );
  // Do not print buyer answer text by default. Operator can use the verifier
  // in a host server after the corresponding lifecycle/approval gate.
  console.log(
    JSON.stringify({
      previewOnly: result.previewOnly,
      checkoutAllowed: result.checkoutAllowed,
      lineKey: result.lineKey,
      designRevision: result.snapshot.designRevision,
    }),
  );
} catch {
  console.error("POD 定制交接验证失败；没有创建商品、购物车或订单。");
  process.exitCode = 1;
}
