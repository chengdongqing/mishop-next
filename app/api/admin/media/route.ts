import { currentUserId } from "@/modules/auth/session";
import { getDatabase } from "@/infrastructure/database";
import { adminReaders } from "@/lib/schema";
import { eq } from "drizzle-orm";
import { sameOriginRequest } from "@/modules/analytics/event-schema";
import { mediaLimit, mediaType } from "@/modules/media/media-types";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { mkdir, open, rename, unlink } from "node:fs/promises";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!sameOriginRequest(request)) return Response.json({ error: "请求来源无效" }, { status: 403 });
  const actor = await currentUserId();
  if (!actor) return Response.json({ error: "请先登录" }, { status: 401 });
  const url = new URL(request.url),
    scope = url.searchParams.get("scope"),
    kind = url.searchParams.get("kind");
  if (
    (scope !== "product" && scope !== "content") ||
    (kind !== "image" && kind !== "video") ||
    (scope === "product" && kind === "video")
  )
    return Response.json({ error: "上传类型无效" }, { status: 400 });
  const [grant] = await getDatabase()
    .select({
      product: adminReaders.canEditCatalog,
      content: adminReaders.canManageContent,
      video: adminReaders.canManageVideos,
    })
    .from(adminReaders)
    .where(eq(adminReaders.userId, actor))
    .limit(1);
  const allowed =
    scope === "product" ? grant?.product : grant?.video || (kind === "image" && grant?.content);
  if (!allowed) return Response.json({ error: "没有媒体上传权限" }, { status: 403 });
  const mime = request.headers.get("content-type")?.split(";")[0]?.toLowerCase() ?? "";
  const format = mediaType(mime, kind);
  if (!format || !request.body) return Response.json({ error: "文件格式不支持" }, { status: 415 });
  const limit = mediaLimit(kind),
    length = Number(request.headers.get("content-length") || 0);
  if (length > limit) return Response.json({ error: "文件超过大小限制" }, { status: 413 });
  const dir = path.join(process.cwd(), "public/uploads"),
    name = randomUUID().replaceAll("-", "") + "." + format.ext,
    temp = path.join(dir, name + ".partial");
  let handle: Awaited<ReturnType<typeof open>> | undefined;
  const reader = request.body.getReader();
  try {
    await mkdir(dir, { recursive: true });
    handle = await open(temp, "wx");
    let total = 0;
    const header = new Uint8Array(16);
    let headerLength = 0,
      validated = false;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > limit) throw Error("文件超过大小限制");
      if (!validated) {
        const take = Math.min(header.length - headerLength, value.length);
        header.set(value.slice(0, take), headerLength);
        headerLength += take;
        if (headerLength === header.length) {
          if (!format.signature(header)) throw Error("文件内容与格式不符");
          validated = true;
        }
      }
      await handle.writeFile(value);
    }
    if (!validated || total === 0) throw Error("图片或视频文件不完整");
    await handle.close();
    handle = undefined;
    await rename(temp, path.join(dir, name));
    return Response.json({ url: "/files/" + name, size: total });
  } catch (error) {
    await reader.cancel().catch(() => {});
    await handle?.close().catch(() => {});
    await unlink(temp).catch(() => {});
    return Response.json(
      {
        error:
          error instanceof Error &&
          ["文件超过大小限制", "文件内容与格式不符", "图片或视频文件不完整"].includes(error.message)
            ? error.message
            : "上传失败，请重试",
      },
      { status: 400 },
    );
  }
}
