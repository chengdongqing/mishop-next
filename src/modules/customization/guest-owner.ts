import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { getRedis } from "@/infrastructure/redis";

const cookieName = "mishop-guest-customization";
const ownerPattern = /^[a-f0-9]{64}$/;
export const guestDraftTtl = 24 * 60 * 60;
export type GuestOwner = string;
const claimKey = (owner: GuestOwner) => "mishop:guest-customization:claim:" + owner;

/** The random browser credential never enters localStorage or cart JSON. Only its
 * hash is used as a server-side namespace. A claimed namespace belongs to one
 * account, so another login cannot replay its draft or access its photos. */
export async function readGuestOwner(allowClaimed = false): Promise<GuestOwner | undefined> {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !ownerPattern.test(token)) return undefined;
  const owner = createHash("sha256").update(token).digest("hex");
  if (!allowClaimed && (await getRedis().get(claimKey(owner)))) return undefined;
  return owner;
}

export async function guestOwnerForMutation(secure: boolean): Promise<GuestOwner> {
  const jar = await cookies();
  let token = jar.get(cookieName)?.value;
  let owner = await readGuestOwner();
  if (!owner || !token) {
    token = randomBytes(32).toString("hex");
    owner = createHash("sha256").update(token).digest("hex");
  }
  jar.set(cookieName, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: guestDraftTtl,
  });
  return owner;
}

export async function claimGuestOwner(owner: GuestOwner, userId: number) {
  const redis = getRedis();
  // Persist the first claimant for as long as every staged object may survive.
  await redis.set(claimKey(owner), String(userId), "EX", guestDraftTtl * 2, "NX");
  return (await redis.get(claimKey(owner))) === String(userId);
}

const quotaScript = `
 local a=tonumber(redis.call('GET',KEYS[1]) or '0')
 local b=tonumber(redis.call('GET',KEYS[2]) or '0')
 local bytes=tonumber(ARGV[1])
 if a+bytes>tonumber(ARGV[2]) or b+bytes>tonumber(ARGV[3]) then return 0 end
 if redis.call('INCRBY',KEYS[1],bytes)==bytes then redis.call('EXPIRE',KEYS[1],ARGV[4]) end
 if redis.call('INCRBY',KEYS[2],bytes)==bytes then redis.call('EXPIRE',KEYS[2],ARGV[4]) end
 return 1
`;
/** Bound both per-browser and global anonymous byte budgets, even if cookies
 * are reset or a browser submits concurrently. Fail closed without Redis. */
export async function reserveGuestBytes(
  owner: GuestOwner,
  kind: "draft" | "upload",
  bytes: number,
) {
  if (!ownerPattern.test(owner) || !Number.isSafeInteger(bytes) || bytes < 1) return false;
  const prefix = "mishop:guest-customization:quota:" + kind + ":";
  const mb = 1024 * 1024;
  return (
    Number(
      await getRedis().eval(
        quotaScript,
        2,
        prefix + owner,
        prefix + "global",
        bytes,
        (kind === "draft" ? 10 : 100) * mb,
        (kind === "draft" ? 100 : 512) * mb,
        guestDraftTtl,
      ),
    ) === 1
  );
}

const uploadKey = (uploadId: string) => "mishop:guest-customization:upload:" + uploadId;
export async function registerGuestUpload(owner: GuestOwner, uploadId: string) {
  if (!ownerPattern.test(owner) || !/^[a-f0-9]{32}$/.test(uploadId))
    throw Error("Upload unavailable");
  if ((await getRedis().set(uploadKey(uploadId), owner, "EX", guestDraftTtl, "NX")) !== "OK")
    throw Error("Upload unavailable");
}
export async function guestOwnsUpload(owner: GuestOwner, uploadId: string) {
  return (
    ownerPattern.test(owner) &&
    /^[a-f0-9]{32}$/.test(uploadId) &&
    (await getRedis().get(uploadKey(uploadId))) === owner
  );
}

/** Anonymous uploads have an independent rate admission before native image
 * decoding, in addition to the bounded byte budget after normalization. */
export async function admitGuestUpload(owner: GuestOwner) {
  if (!ownerPattern.test(owner)) return false;
  const prefix = "mishop:guest-customization:upload-rate:";
  const redis = getRedis();
  if (
    Number(await redis.eval(quotaScript, 2, prefix + owner, prefix + "global", 1, 4, 30, 10)) !== 1
  )
    return false;
  // Tiny uploads also have a daily count cap independent of their byte size.
  const daily = "mishop:guest-customization:upload-count:";
  return (
    Number(
      await redis.eval(quotaScript, 2, daily + owner, daily + "global", 1, 30, 300, guestDraftTtl),
    ) === 1
  );
}
