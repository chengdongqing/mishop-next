import {
  createHash,
  createPrivateKey,
  createPublicKey,
  randomBytes,
  sign,
  verify,
} from "node:crypto";
import { lstat, readFile, realpath, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import {
  canonicalRuntimeJson,
  validateRuntimeSku,
  validateRuntimeSelection,
} from "./runtime-artifact.ts";
import { canonicalHandoffSelection } from "./runtime-handoff.ts";
import { loadRuntimeArtifact, loadRuntimeAsset } from "./runtime-files.ts";

type Data = Record<string, unknown>;
export interface BuyerChallenge {
  kind: "shoppaas.pod.buyer-challenge";
  version: 1;
  issuer: string;
  audience: string;
  challenge: string;
  issuedAt: number;
  expiresAt: number;
  hostProductId: number;
  hostSkuId: number;
  campaignId: number;
  podProductId: number;
  designRevision: string;
  podSkuId?: number;
}
export interface BuyerReceipt extends Omit<BuyerChallenge, "kind" | "issuer" | "audience"> {
  kind: "shoppaas.pod.buyer-customization";
  issuer: string;
  audience: string;
  customizationId: string;
  selectionDigest: string;
  snapshotDigest: string;
  status: "validated-preview";
  productionProof: null;
}
export interface BuyerHandoffConfig {
  hostOrigin: string;
  runtimeOrigin: string;
  hostPublicKey: string;
  runtimePrivateKey: string;
  artifactRoot: string;
  storageRoot: string;
}
const digest = (value: unknown) =>
  createHash("sha256").update(canonicalRuntimeJson(value)).digest("hex");
const object = (v: unknown): Data => {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw Error("invalid object");
  return v as Data;
};
function exactOrigin(raw: string) {
  const u = new URL(raw);
  if (
    u.origin !== raw ||
    u.username ||
    u.password ||
    (u.protocol !== "https:" &&
      !(u.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname)))
  )
    throw Error("invalid configured origin");
  return u.origin;
}
const hex64 = /^[a-f0-9]{64}$/;
const validId = (x: unknown) => typeof x === "number" && Number.isSafeInteger(x) && x > 0;
async function trustedRoot(path: string) {
  if (!isAbsolute(path) || !(await lstat(path)).isDirectory() || (await realpath(path)) !== path)
    throw Error("invalid storage directory");
  return path;
}
export function verifyBuyerChallenge(
  token: string,
  config: BuyerHandoffConfig,
  now: number,
): BuyerChallenge {
  const host = exactOrigin(config.hostOrigin),
    runtime = exactOrigin(config.runtimeOrigin);
  if (host === runtime || !/^[A-Za-z0-9_-]{1,4096}$/.test(token))
    throw Error("invalid challenge encoding");
  const e = object(JSON.parse(Buffer.from(token, "base64url").toString("utf8")));
  if (Object.keys(e).sort().join(",") !== "payload,signature")
    throw Error("invalid challenge envelope");
  const p = object(e.payload);
  const allowed = [
    "kind",
    "version",
    "issuer",
    "audience",
    "challenge",
    "issuedAt",
    "expiresAt",
    "hostProductId",
    "hostSkuId",
    "campaignId",
    "podProductId",
    "designRevision",
    "podSkuId",
  ];
  if (
    Object.keys(p).some((k) => !allowed.includes(k)) ||
    p.kind !== "shoppaas.pod.buyer-challenge" ||
    p.version !== 1 ||
    p.issuer !== host ||
    p.audience !== runtime ||
    !hex64.test(String(p.challenge)) ||
    !hex64.test(String(p.designRevision)) ||
    !["hostProductId", "hostSkuId", "campaignId", "podProductId"].every((k) => validId(p[k])) ||
    (p.podSkuId !== undefined && !validId(p.podSkuId)) ||
    typeof p.issuedAt !== "number" ||
    !Number.isSafeInteger(p.issuedAt) ||
    p.expiresAt !== p.issuedAt + 600 ||
    p.issuedAt > now ||
    Number(p.expiresAt) <= now
  )
    throw Error("invalid challenge binding");
  const key = createPublicKey(config.hostPublicKey);
  if (
    key.asymmetricKeyType !== "ed25519" ||
    typeof e.signature !== "string" ||
    !/^[A-Za-z0-9_-]{86}$/.test(e.signature) ||
    !verify(null, Buffer.from(canonicalRuntimeJson(p)), key, Buffer.from(e.signature, "base64url"))
  )
    throw Error("invalid challenge signature");
  return p as unknown as BuyerChallenge;
}
/** POD alone owns the complete selection and its immutable artifact reference.
 * No remote callback, host DB access, client price, print output or checkout. */
export async function createBuyerCustomization(
  token: string,
  rawSelection: unknown,
  config: BuyerHandoffConfig,
  now: number,
) {
  const challenge = verifyBuyerChallenge(token, config, now);
  const artifact = await loadRuntimeArtifact(config.artifactRoot, challenge.designRevision);
  if (
    artifact.campaignId !== challenge.campaignId ||
    artifact.podProductId !== challenge.podProductId ||
    validateRuntimeSku(artifact, challenge.podSkuId) !== challenge.podSkuId
  )
    throw Error("artifact binding mismatch");
  const selection = canonicalHandoffSelection(artifact, rawSelection);
  if (selection.podSkuId !== challenge.podSkuId) throw Error("SKU mismatch");
  for (const asset of artifact.assets) await loadRuntimeAsset(config.artifactRoot, asset.file);
  const validation = validateRuntimeSelection(artifact, selection);
  const root = await trustedRoot(config.storageRoot);
  const customizationId = randomBytes(24).toString("hex");
  const snapshot = {
    kind: "shoppaas.pod.native-customization",
    version: 1,
    customizationId,
    challenge,
    selection,
    validation,
    artifactRevision: artifact.designRevision,
    assetsDigest: digest(artifact.assets),
    status: "validated-preview",
    productionProof: null,
  };
  const payload: BuyerReceipt = {
    ...challenge,
    kind: "shoppaas.pod.buyer-customization",
    issuer: config.runtimeOrigin,
    audience: config.hostOrigin,
    customizationId,
    selectionDigest: digest(selection),
    snapshotDigest: digest(snapshot),
    status: "validated-preview",
    productionProof: null,
  };
  const key = createPrivateKey(config.runtimePrivateKey);
  if (key.asymmetricKeyType !== "ed25519") throw Error("invalid signing key");
  const receipt = {
    payload,
    signature: sign(null, Buffer.from(canonicalRuntimeJson(payload)), key).toString("base64url"),
  };
  // Exactly one success per signed challenge. Atomic exclusive reservation
  // precedes the record write. A process failure requires fresh launch.
  await writeFile(
    join(root, "challenge-" + challenge.challenge + ".json"),
    canonicalRuntimeJson({ customizationId }),
    { flag: "wx", mode: 0o600 },
  );
  await writeFile(
    join(root, customizationId + ".json"),
    canonicalRuntimeJson({ ...snapshot, receipt }),
    { flag: "wx", mode: 0o600 },
  );
  return receipt;
}
export async function readBuyerHandoffConfig(env = process.env): Promise<BuyerHandoffConfig> {
  if (env.POD_BUYER_HANDOFF_ENABLED !== "true") throw Error("disabled");
  const val = (k: string) => {
    const v = env[k]?.trim();
    if (!v) throw Error("missing config");
    return v;
  };
  const readKey = async (name: string) => {
    const file = val(name);
    if (!isAbsolute(file) || (await lstat(file)).size > 16384) throw Error("invalid key file");
    return readFile(file, "utf8");
  };
  return {
    hostOrigin: exactOrigin(val("POD_BUYER_HOST_ORIGIN")),
    runtimeOrigin: exactOrigin(val("POD_BUYER_RUNTIME_ORIGIN")),
    hostPublicKey: await readKey("POD_BUYER_HOST_PUBLIC_KEY_FILE"),
    runtimePrivateKey: await readKey("POD_BUYER_PRIVATE_KEY_FILE"),
    artifactRoot: val("POD_RUNTIME_ARTIFACT_DIR"),
    storageRoot: await trustedRoot(val("POD_BUYER_STORAGE_DIR")),
  };
}
