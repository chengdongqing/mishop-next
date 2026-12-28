import "server-only";
import { ApiError } from "./http";

/** Bound bytes while reading, before invoking the platform multipart parser.
 * Content-Length is only a preliminary hint; chunked/lying requests remain
 * subject to the same cap. Existing media services validate actual pixels. */
export async function boundedMultipart(request: Request, maximum: number) {
  const type = request.headers.get("content-type") ?? "";
  if (
    type.length > 512 ||
    !/^multipart\/form-data\s*;/i.test(type) ||
    !/(?:;\s*)boundary=/i.test(type)
  )
    throw new ApiError(415, "multipart_required");
  if (Number(request.headers.get("content-length") ?? 0) > maximum)
    throw new ApiError(413, "body_too_large");
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "invalid_multipart");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > maximum) {
        await reader.cancel();
        throw new ApiError(413, "body_too_large");
      }
      chunks.push(value);
    }
    const data = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      data.set(chunk, offset);
      offset += chunk.length;
    }
    return await new Response(data, { headers: { "Content-Type": type } }).formData();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "invalid_multipart");
  } finally {
    reader.releaseLock();
  }
}

export function imageFile(value: FormDataEntryValue | null): File {
  if (
    !(value instanceof File) ||
    !["image/jpeg", "image/png", "image/webp"].includes(value.type) ||
    !value.size
  )
    throw new ApiError(400, "invalid_image");
  return value;
}
