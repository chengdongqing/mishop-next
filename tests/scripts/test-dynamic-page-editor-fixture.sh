#!/usr/bin/env bash
# Isolated Next development view: only cloned fixture files and synthetic data;
# never read or write a real catalog or use user's authentication session.
set -euo pipefail
[[ "${MISHOP_DYNAMIC_EDITOR_TEST:-}" == 1 ]] || exit 1
SRC=$(cd "$(dirname "$0")/../.." && pwd)
WORK=$(mktemp -d /tmp/mishop-dynamic-editor.XXXXXX)
APP="$WORK/app"
mkdir "$APP"
PID=''
cleanup(){ if [[ -n "$PID" ]]; then kill "$PID" 2>/dev/null || true; wait "$PID" 2>/dev/null || true; fi; rm -rf "$WORK"; }
trap cleanup EXIT INT TERM
rsync -a --exclude=node_modules --exclude=.next --exclude=.git --exclude=.idea --exclude='.env*' --exclude='/public/uploads/' --exclude='/public/pod-plugin-assets/' "$SRC/" "$APP/"
cp -cR "$SRC/node_modules" "$APP/node_modules"
cd "$APP"
python3 - <<'PY'
from pathlib import Path
import os
p=Path("src/app/admin/layout.tsx")
s=p.read_text(); a=s.index("  const userId = await currentUserId();"); b=s.index("  return (",a)
s=s[:a]+'''  const userId = 1;
  const permission = {name:"合成管理员",system:true,overview:true,catalog:true,catalogEdit:true,orders:true,reviewReturns:true,receiveReturns:true,videos:true,reviews:true,customers:true,content:true,legal:true,appearance:true,diagnostics:true,launch:true,flash:true};
  const roles: {name:string}[] = [];
'''+s[b:]; p.write_text(s)
Path("src/proxy.ts").unlink(missing_ok=True)
def stub(file, signature, body):
 p=Path(file); s=p.read_text(); assert signature in s, file; s=s.replace(signature, signature+"\n  return "+body+" as never;\n", 1); p.write_text(s)
stub("src/modules/admin/catalog.ts",'export async function requireCatalogReader(callback = "/admin") {',"{id:1,canReadCatalog:true,canEditCatalog:true,canPublish:true}")
stub("src/modules/admin/editor.ts","export async function getEditor(id: number) {",'''{version:"fixture",canEdit:true,canPublish:false,categories:[{id:1,name:"手机",parentId:0}],labels:[],snapshot:{id,name:"合成测试商品",slug:null,enabled:false,categoryId:1,description:null,pictureUrl:"/logo.png",staticDetails:null,detailMode:"dynamic",detailTemplate:null,dynamicTabs:[],labelIds:[],variants:[]}}''')
stub("src/modules/admin/taxonomy.ts","export async function readTaxonomy() {",'''{categories:[{id:1,name:"手机",parentId:0}],labels:[],canCreate:true,canEdit:true}''')
stub("src/modules/admin/product-audit.ts","export async function readProductAudit(id: number) {","{createdAt:null,creator:null,unpublished:null,published:null}")
stub("src/customization/server/auth.ts","export async function customizationPermission(): Promise<CustomizationPermission> {",'"editor"')
stub("src/customization/services/artwork.ts","export function fetchArtworkPageable(data: Partial<ArtworkRequest> = {}) {",'''Promise.resolve({ok:true,data:data.name ? {rows:[],total:0} : {rows:[{id:7,name:"合成设计",width:800,high:600,publish:false,update:false,status:"",createtime:0,updatetime:0}],total:1}})''')
stub("src/customization/services/artwork.ts","export function fetchArtwork(id: number | string) {",'''Promise.resolve({ok:true,data:{id:Number(id),name:"合成设计",preview_image:"",thumb_image:"",status:null,publish:false,type:"image",update:false,width:800,high:600,style:"",clipart_categories:[],templates:[{id:1,tid:1,name:"默认模板",layers:[],sort:0,currency_symbol:"$"}],plan_config:{type:0,title:"",placeholder:""}}})''')


# This browser fixture intentionally tests the pre-migration fallback.
p=Path("src/app/admin/products/[id]/dynamic-page-actions.ts");
p.write_text('"use server";\nexport async function readDynamicPageLibrary(_productId?: number) { return {ok:false,error:"not_configured"} as const; }\nexport async function readDynamicPageDraft(_id: number){throw Error("No DB in fixture");}\nexport async function storeDynamicPageDraft(_productId: number|undefined,_draft: unknown) { throw Error("No DB writes in fixture"); }\nexport async function bindDynamicPageDraft(_productId:number,_pageId:number|null){throw Error("No DB writes in fixture");}\nexport async function deleteDynamicPageDraft(_id:number,_revision:number){throw Error("No DB writes in fixture");}\nexport async function publishDynamicPageDraft(_id:number,_revision:number){throw Error("No DB writes in fixture");}\n')
# Independent page pagination browser fixture. Service behavior is tested
# against isolated MySQL separately; this only drives synthetic UI responses.
with p.open("a") as f:
 f.write("""
export async function readDynamicCatalogPages(_query:unknown={},_publishedOnly=false){return {ok:false,error:"not_configured"} as const;}
export async function readDynamicPageSummary(_id:number){return {ok:false,error:"not_configured"} as const;}
""")
if os.environ.get("MISHOP_PAGE_CATALOG_FIXTURE")=="1":
 p.write_text(""""use server";
const items=Array.from({length:60},(_,i)=>({id:i+1,name:"Fixture page "+String(i).padStart(2,"0"),format:"tsx",published:true,references:i===59?1:0,revision:1}));
export async function readDynamicCatalogPages(q:{page?:number;pageSize?:number;search?:string}={},publishedOnly=false){
 const list=items.filter(p=>(!publishedOnly||p.published)&&p.name.toLowerCase().includes((q.search??"").toLowerCase()));
 const size=q.pageSize??12,page=Math.min(q.page??1,Math.max(1,Math.ceil(list.length/size)));
 return {ok:true,data:{items:list.slice((page-1)*size,page*size),total:list.length,page,pageSize:size}} as const;
}
export async function readDynamicPageSummary(id:number){const row=items.find(p=>p.id===id);return row?{ok:true,data:row} as const:{ok:false,error:"invalid"} as const}
export async function readDynamicPageLibrary(){return {ok:true,data:{items:items.slice(0,10),selected:null}} as const}
export async function readDynamicPageDraft(){throw Error("No DB in fixture")}
export async function storeDynamicPageDraft(){throw Error("No DB in fixture")}
export async function bindDynamicPageDraft(){throw Error("No DB in fixture")}
export async function deleteDynamicPageDraft(){throw Error("No DB in fixture")}
""")

PY
PORT=$(node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
export MISHOP_DYNAMIC_TEST_ORIGIN="http://127.0.0.1:$PORT"
export AUTH_SECRET="$(openssl rand -hex 32)" AUTH_TRUST_HOST=true NEXT_TELEMETRY_DISABLED=1
export DATABASE_URL="mysql://fixture:fixture@127.0.0.1:9/mishop_test" REDIS_URL="redis://127.0.0.1:9"
vp run build:dynamic-page-assets
node_modules/.bin/next dev --hostname 127.0.0.1 --port "$PORT" >"$WORK/server.log" 2>&1 &
PID=$!
for i in $(seq 1 60); do if grep -q 'Ready' "$WORK/server.log"; then break; fi; if ! kill -0 "$PID" 2>/dev/null; then tail -30 "$WORK/server.log"; exit 1; fi; sleep 1; done
node "${MISHOP_DYNAMIC_EDITOR_BROWSER_TEST:-tests/scripts/test-dynamic-page-editor-browser.mjs}" || { tail -55 "$WORK/server.log"; exit 1; }
