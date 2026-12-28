import "server-only";
import { z } from "zod";
import { legalKinds, legalLocales } from "@/modules/legal/defaults";
import { readLegalDocument } from "@/modules/legal/repository";
import { api, query } from "./http";
export const legalGet = api(async (request, params) => {
  const kind = z.enum(legalKinds).parse(params.kind);
  const { locale } = query(
    request,
    z.strictObject({ locale: z.enum(legalLocales).default("zh-CN") }),
  );
  return { document: await readLegalDocument(kind, locale) };
});
