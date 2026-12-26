"use server";
import { Result } from "@/lib/result";
import { currentUserId } from "@/modules/auth/session";
import { normalizeAvatar, storeAvatar } from "@/modules/media/avatar";

export async function uploadAvatar(file: File) {
  const owner = await currentUserId();
  if (!owner) return Result.fail("avatar_auth_required");
  let bytes: Buffer;
  try {
    bytes = await normalizeAvatar(file);
  } catch {
    return Result.fail("avatar_invalid_image");
  }
  try {
    return Result.ok(await storeAvatar(owner, bytes));
  } catch {
    return Result.fail("avatar_upload_failed");
  }
}
