import { currentUserId } from "@/modules/auth/session";
import { uploadIdSchema } from "@/modules/customization/buyer-upload-image";
import { readOrderOriginal } from "@/modules/customization/buyer-upload-repository";
export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ orderId: string; id: string }> },
) {
  try {
    const user = await currentUserId(),
      p = await params,
      id = uploadIdSchema.safeParse(p.id),
      orderId = Number(p.orderId);
    if (!user || !id.success || !Number.isSafeInteger(orderId) || orderId < 1)
      return new Response(null, { status: 404 });
    const preview = new URL(request.url).searchParams.get("preview") === "1";
    const image = await readOrderOriginal(user, orderId, id.data, preview);
    if (!image) return new Response(null, { status: 404 });
    const extension = image.mime === "image/jpeg" ? "jpg" : image.mime.split("/")[1];
    return new Response(new Uint8Array(image.bytes), {
      headers: {
        "Content-Type": image.mime,
        "Content-Disposition": preview
          ? "inline"
          : `attachment; filename="buyer-original-${id.data}.${extension}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
