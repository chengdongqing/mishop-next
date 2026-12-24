import path from "node:path";
import { stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { byteRange, mediaMime } from "@/modules/media/media-types";

export const runtime = "nodejs";
export async function GET(request: Request, { params }: { params: Promise<{ filename: string }> }) {
  const { filename } = await params;
  if (!/^[a-zA-Z0-9_-]{1,100}\.(?:jpe?g|png|gif|webp|mp4|webm)$/i.test(filename))
    return new Response(null, { status: 404 });
  const mime = mediaMime(filename);
  if (!mime) return new Response(null, { status: 404 });
  const file = path.join(process.cwd(), "public", "uploads", filename);
  try {
    const info = await stat(file);
    if (!info.isFile()) return new Response(null, { status: 404 });
    const headers = new Headers({
      "Content-Type": mime,
      "X-Content-Type-Options": "nosniff",
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=31536000, immutable",
    });
    const raw = request.headers.get("range");
    if (raw) {
      const range = byteRange(raw, info.size);
      if (!range)
        return new Response(null, {
          status: 416,
          headers: { "Content-Range": "bytes */" + info.size },
        });
      headers.set("Content-Range", "bytes " + range.start + "-" + range.end + "/" + info.size);
      headers.set("Content-Length", String(range.end - range.start + 1));
      return new Response(
        Readable.toWeb(createReadStream(file, range)) as ReadableStream<Uint8Array>,
        { status: 206, headers },
      );
    }
    headers.set("Content-Length", String(info.size));
    return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream<Uint8Array>, {
      headers,
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
