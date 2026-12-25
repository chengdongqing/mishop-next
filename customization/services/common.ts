import * as rpc from "./rpc-actions";
import type { ResourceType } from "@pod/enums/resource";
import type { IResource, IResourceCategory } from "@pod/types/resource";
import type { ILanguagePack } from "@pod/types/translate";
import { requestRpc, requestExistingBuyerUpload, type Page } from "@pod/utils/request";
import type { ResourceRecord, AssetResult } from "@pod/contracts/api/resources";
import type { PageResult } from "@pod/contracts/api/v1";
import { legacyResource, relationInput, resourcePage } from "./resource-adapter";

export interface IShopInfo {
  domain: string;
  shoplogo: string;
  shopname: string;
}
export function fetchShopInfo() {
  return requestRpc<{ domain: string; logoUrl: string; name: string }, IShopInfo>(
    () => rpc.shopConfig({}),
    (v) => ({
      domain: v.domain,
      shoplogo: v.logoUrl,
      shopname: v.name,
    }),
  );
}
type UploadResult = {
  name: string;
  url: string;
  fullurl: string;
  img_url?: string;
  original_img_url?: string;
};
function renderUpload(v: AssetResult): UploadResult {
  return {
    name: v.name,
    url: v.url,
    fullurl: v.url,
    img_url: v.url,
    original_img_url: v.originalUrl || v.url,
  };
}
function uploadForm(file: File) {
  const form = new FormData();
  form.append("file", file);
  return form;
}
export function uploadFile(
  file: File,
  _name?: string,
  _type?: string,
  _limitsize?: number,
  _unprocessGif?: boolean,
) {
  return requestRpc<AssetResult, UploadResult>(
    () => rpc.uploadAdminAsset({ form: uploadForm(file) }),
    renderUpload,
  );
}
export function uploadStorefrontFile(file: File) {
  return requestExistingBuyerUpload<AssetResult, UploadResult>(uploadForm(file), renderUpload);
}
export function fetchRelationResource(type: ResourceType, relation_id: number) {
  return requestRpc<PageResult<ResourceRecord>, Page<IResource>>(
    () => rpc.listRelations({ query: { type, categoryId: relation_id, pageSize: 500 } }),
    resourcePage<IResource>,
  );
}
export function modifyRelationResource(data: Partial<IResource>) {
  return requestRpc<ResourceRecord, IResource>(
    () => rpc.updateRelation({ params: { id: data.id }, body: relationInput(data) }),
    legacyResource<IResource>,
  );
}
export function deleteRelationResource(id: number) {
  return requestRpc<{ deleted: boolean }, boolean>(
    () => rpc.deleteRelation({ params: { id: id } }),
    (v) => v.deleted,
  );
}
export function orderRelationResource(ids: string) {
  return requestRpc<{ ordered: boolean }, boolean>(
    () => rpc.orderRelations({ body: { ids: ids.split(",").filter(Boolean).map(Number) } }),
    (v) => v.ordered,
  );
}
export function createResourceRelation(data: Partial<IResource>) {
  return requestRpc<ResourceRecord, IResource>(
    () => rpc.createRelation({ body: relationInput(data) }),
    legacyResource<IResource>,
  );
}
export function fetchRelationTreeResources(id: number) {
  return requestRpc<{ items: ResourceRecord[] }, IResourceCategory[]>(
    () => rpc.listClipartTreeResources({ params: { id: id } }),
    (v) => v.items.map(legacyResource<IResourceCategory>),
  );
}
export function fetchLanguagePack() {
  return requestRpc<
    { language: string; font: string; strings: ILanguagePack["translate"] },
    ILanguagePack
  >(
    () => rpc.translations({}),
    (v) => ({
      lang_back: v.language,
      lang_font: v.font,
      translate: v.strings,
    }),
  );
}
type Language = { lang: string; name: string };
export function fetchAllLanguages() {
  return requestRpc<{ items: Language[] }, Language[]>(
    () => rpc.languages({ query: { scope: "all" } }),
    (v) => v.items,
  );
}
export function fetchAvailableLanguages() {
  return requestRpc<{ items: Language[] }, Language[]>(
    () => rpc.languages({ query: { scope: "available" } }),
    (v) => v.items,
  );
}
