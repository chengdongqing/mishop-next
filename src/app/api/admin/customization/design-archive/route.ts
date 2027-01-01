import { getRedis } from "@/infrastructure/redis";
import { currentUserId } from "@/modules/auth/session";
import { ApiError, endpoint, readZipBody } from "@pod/server/api/request-policy";
import {
  exportDesignArchiveDownload,
  importDesignArchive,
} from "@pod/server/portable/design-archive";
import {
  maxDesignArchiveBytes,
  isDesignTemplateSlug,
  type DesignTemplateSlug,
} from "@pod/contracts/api/design-archive";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { designArchiveDisposition } from "@pod/utils/design-archive-filename";

export const runtime = "nodejs";

type ArchiveRequest =
  | { kind: "import" }
  | { kind: "export"; id: number }
  | { kind: "template"; slug: DesignTemplateSlug };

async function archiveRequest(request: Request): Promise<ArchiveRequest> {
  const query = new URL(request.url).searchParams;
  const artworkId = query.get("artworkId");
  const template = query.get("template");
  let operation: ArchiveRequest;
  if (request.method === "POST" && query.size === 0) {
    operation = { kind: "import" };
  } else if (
    request.method === "GET" &&
    query.size === 1 &&
    artworkId &&
    /^[1-9]\d{0,9}$/.test(artworkId) &&
    Number(artworkId) <= 4_294_967_295
  ) {
    operation = { kind: "export", id: Number(artworkId) };
  } else if (
    request.method === "GET" &&
    query.size === 1 &&
    template &&
    isDesignTemplateSlug(template)
  ) {
    operation = { kind: "template", slug: template };
  } else {
    throw new ApiError("BAD_REQUEST", "设计包请求参数无效", 400);
  }
  const userId = await currentUserId();
  if (!userId) throw new ApiError("UNAUTHORIZED", "请先登录 MiShop", 401);
  const count = await getRedis().eval(
    "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],10) end; return n",
    1,
    `mishop:design-archive:${request.method}:${userId}`,
  );
  if (typeof count !== "number" || count > 4)
    throw new ApiError("TOO_MANY_REQUESTS", "设计包操作过于频繁，请稍后重试", 429);
  return operation;
}

async function readBuiltinTemplate(slug: DesignTemplateSlug) {
  // Validate the whitelist before this call; no input can enter the path
  // other than one of the known packaged filenames. Never read from public.
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = new Uint8Array(
      await readFile(join(process.cwd(), "src/customization/builtin-templates", slug + ".zip")),
    );
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT")
      throw new ApiError("NOT_FOUND", "设计模板不存在", 404);
    throw error;
  }
  if (!bytes.length || bytes.length > maxDesignArchiveBytes)
    throw new ApiError("SERVICE_UNAVAILABLE", "设计模板不可用", 503);
  return bytes;
}

export const GET = endpoint(
  async ({ request }) => {
    const operation = await archiveRequest(request);
    if (operation.kind === "template") {
      return new Response(await readBuiltinTemplate(operation.slug), {
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="${operation.slug}.zip"`,
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    if (operation.kind !== "export") throw new ApiError("BAD_REQUEST", "设计包请求参数无效", 400);
    const { id } = operation;
    const archive = await exportDesignArchiveDownload(id);
    return new Response(archive.bytes, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": designArchiveDisposition(archive.name, id),
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
  { requiresEdit: true },
);

export const POST = endpoint(
  async ({ request }) => {
    await archiveRequest(request);
    return importDesignArchive(await readZipBody(request, maxDesignArchiveBytes));
  },
  { requiresEdit: true, maxBodyBytes: maxDesignArchiveBytes },
);
