import "server-only";
import { getMedia } from "@pod/server/store";
import { downloadGoogleFont } from "./operations";
import { mediaResponse } from "./media-operations";
import { ApiError, endpoint } from "./request-policy";

export const getAsset = endpoint<{ key: string }>(async ({ params }) => {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(params.key))
    throw new ApiError("NOT_FOUND", "文件不存在", 404);
  const media = await getMedia(params.key);
  if (!media) throw new ApiError("NOT_FOUND", "文件不存在", 404);
  return mediaResponse(media);
});
export const getGoogleFontAsset = endpoint<{ key: string }>(({ params, admin }) =>
  downloadGoogleFont(params.key, admin),
);
