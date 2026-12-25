/** Print a preview-only native runtime link from an approved local artifact.
 * No remote request, catalog mutation, login transfer or real checkout. */
import { parseArgs } from "node:util";
import {
  readApprovedRuntimeArtifact,
  createRuntimePreviewTarget,
} from "@/modules/pod/runtime-artifact";
const { values } = parseArgs({
  options: {
    artifact: { type: "string" },
    "runtime-origin": { type: "string" },
    "campaign-id": { type: "string" },
    "pod-product-id": { type: "string" },
    revision: { type: "string" },
    "pod-sku-id": { type: "string" },
  },
});
try {
  if (
    !values.artifact ||
    !values["runtime-origin"] ||
    !values["campaign-id"] ||
    !values["pod-product-id"] ||
    !values.revision
  )
    throw new Error(
      "参数：--artifact <已批准运行时文件> --runtime-origin <可信POD origin> --campaign-id <ID> --pod-product-id <ID> --revision <sha256> [--pod-sku-id <ID>]",
    );
  const expected = {
    campaignId: Number(values["campaign-id"]),
    podProductId: Number(values["pod-product-id"]),
    designRevision: values.revision,
    ...(values["pod-sku-id"] ? { podSkuId: Number(values["pod-sku-id"]) } : {}),
  };
  const artifact = await readApprovedRuntimeArtifact(values.artifact, expected);
  const target = createRuntimePreviewTarget(artifact, expected, values["runtime-origin"]);
  console.log(target.href);
  console.log("仅预览链接，未更改任何商城目录、账户或订单。");
} catch (error) {
  console.error(error instanceof Error ? error.message : "POD 原生运行时验证失败");
  process.exitCode = 1;
}
