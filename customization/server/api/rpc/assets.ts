import "server-only";
import { googleFontFamilies, googleFontVariants } from "@pod/server/api/operations";
import { uploadMedia } from "@pod/server/api/media-operations";
import { defineProcedure, readRpcForm } from "./policy";
import { invalid, string } from "@pod/server/api/validation";

async function upload(data: FormData | undefined, admin: boolean) {
  const form = readRpcForm(data);
  for (const field of form.keys())
    if (field !== "file" || form.getAll(field).length !== 1)
      invalid(field, "不支持或重复的上传字段");
  const value = await uploadMedia(form, admin, false);
  return { key: value.key, name: value.name, url: value.url };
}
export const uploadAdminAsset = defineProcedure(({ form }) => upload(form, true));

export const listGoogleFonts = defineProcedure(async ({ query }) => {
  for (const key of query.keys())
    if (key !== "search" || query.getAll(key).length !== 1) invalid(key, "不支持或重复的查询参数");
  return { items: await googleFontFamilies(query.get("search") || "") };
});
export const getGoogleFont = defineProcedure(({ params }) =>
  googleFontVariants(string(params.family, "family", 150)),
);
