import { getLocale } from "next-intl/server";
import type { Metadata } from "next";
import { legalLocale, legalLocales, metadataFromMarkdown, type LegalKind } from "@/modules/legal/defaults";
import { readLegalDocument } from "@/modules/legal/repository";
import LegalMarkdown from "@/modules/legal/markdown";
export type { LegalContent } from "@/modules/legal/defaults";
async function selectedLocale(explicit?:unknown){
 return typeof explicit==="string"&&legalLocales.includes(explicit as typeof legalLocales[number])?legalLocale(explicit):legalLocale(await getLocale());
}
export async function legalMetadata(kind:LegalKind,explicit?:unknown):Promise<Metadata>{
 const record=await readLegalDocument(kind,await selectedLocale(explicit));
 return metadataFromMarkdown(record.markdown);
}
export default async function LegalDocument({kind,locale}:{kind:LegalKind;locale?:unknown}){
 const record=await readLegalDocument(kind,await selectedLocale(locale));
 return <LegalMarkdown record={record}/>;
}
