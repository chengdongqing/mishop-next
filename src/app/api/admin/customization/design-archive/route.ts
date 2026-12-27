import { getRedis } from "@/infrastructure/redis";
import { currentUserId } from "@/modules/auth/session";
import { ApiError, endpoint, readZipBody } from "@pod/server/api/request-policy";
import { exportDesignArchive, importDesignArchive } from "@pod/server/portable/design-archive";
import { maxDesignArchiveBytes } from "@pod/server/portable/design-zip";

export const runtime = "nodejs";

async function archiveRequest(request: Request) {
  const query = new URL(request.url).searchParams;
  const value = query.get("artworkId");
  if (
    request.method === "POST"
      ? query.size !== 0
      : query.size !== 1 || !value || !/^[1-9]\d{0,9}$/.test(value) || Number(value) > 4_294_967_295
  )
    throw new ApiError("BAD_REQUEST", "设计包请求参数无效", 400);
  const userId = await currentUserId();
  if (!userId) throw new ApiError("UNAUTHORIZED", "请先登录 MiShop", 401);
  const count = await getRedis().eval(
    "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],10) end; return n",
    1,
    `mishop:design-archive:${request.method}:${userId}`,
  );
  if (typeof count !== "number" || count > 4)
    throw new ApiError("TOO_MANY_REQUESTS", "设计包操作过于频繁，请稍后重试", 429);
  return Number(value);
}

export const GET = endpoint(
  async ({ request }) => {
    const id = await archiveRequest(request);
    return new Response(await exportDesignArchive(id), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="artwork-${id}.zip"`,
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
