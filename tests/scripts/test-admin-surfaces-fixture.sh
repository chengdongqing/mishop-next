#!/bin/bash
# Isolated actual MiShop admin page styling smoke. No credentials or real database.
set -euo pipefail
if [[ "${MISHOP_ADMIN_APPEARANCE_TEST:-}" != "1" || -z "${MISHOP_TEST_BROWSER_PACKAGE:-}" ]]; then exit 1; fi
SRC="$(cd "$(dirname "$0")/../.." && pwd)"
WORK=$(mktemp -d /tmp/mishop-admin-surfaces.XXXXXX)
APP="$WORK/app"
mkdir "$APP"
PID=""
cleanup() {
 if [[ -n "$PID" ]]; then kill "$PID" 2>/dev/null || true; wait "$PID" 2>/dev/null || true; fi
 rm -rf "$WORK"
}
trap cleanup EXIT INT TERM
rsync -a --exclude=node_modules --exclude=.next --exclude=.git --exclude=.idea --exclude=.pnpm-store --exclude='.env*' "$SRC/" "$APP/"
cp -cR "$SRC/node_modules" "$APP/node_modules"
cd "$APP"
# Only fixture copy changes data/auth; real page markup, components and CSS remain exact.
python3 - <<'PY'
from pathlib import Path
p=Path('src/app/admin/layout.tsx');s=p.read_text();start=s.index('  const userId = await currentUserId();');end=s.index('  return (',start)
s=s[:start]+'''  const userId = 1;
  const permission = {name:"主题测试管理员",avatar:null,system:true,overview:true,catalog:true,orders:true,reviewReturns:true,receiveReturns:true,videos:true,reviews:true,customers:true,content:true};
  const roles: {name:string}[] = [];
'''+s[end:];p.write_text(s)
Path('src/proxy.ts').unlink()
def stub(file, signature, body):
 p=Path(file);s=p.read_text();assert signature in s,file;s=s.replace(signature,signature+'\n  return '+body+' as never;\n',1);p.write_text(s)
stub('src/modules/admin/catalog.ts','export async function requireCatalogReader(callback = "/admin") {','{id:1,canReadOverview:true,canReadCatalog:true,canReadOrders:true,canManageContent:true,canReadBehavior:false}')
stub('src/modules/admin/overview.ts','export async function readOrderOverview(period: SalesPeriod = "day") {','{period,total:0,status:[],trend:[],salesTrend:[],bestSellers:[],customers:[],today:{amount:"0",orders:0,units:0},current:{amount:"0",orders:0,units:0},previous:{amount:"0",orders:0,units:0},paidAmount:"0.00",paidCount:0,averagePaid:"0.00",buyers:0,repeatBuyers:0}')
stub('src/modules/admin/content.ts','export async function readHomeContent() {','{ads:[],quickLinks:[],navs:[],navItems:[],hero:[],heroItems:[],bricks:[],tabs:[],tabItems:[],productOptions:[],categoryOptions:[],labelOptions:[]}')
stub('src/modules/admin/orders.ts','  callback = "/admin/orders",\n) {','{rows:[],total:0,current:1,pageSize:20,counts:[],operations:{},canSearchCustomers:false,selectedCustomer:null}')
stub('src/modules/admin/editor.ts','export async function getEditor(id: number) {','{version:"fixture",canEdit:true,canPublish:false,categories:[{id:1,name:"测试分类",parentId:0}],labels:[],snapshot:{id:1,name:"主题测试商品",slug:null,pictureUrl:null,categoryId:1,enabled:false,description:null,staticDetails:null,detailMode:"static",detailTemplate:null,variants:[],labelIds:[]}}')
PY
PORT=$(node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
export MISHOP_ADMIN_APPEARANCE_TEST_ORIGIN="http://127.0.0.1:$PORT" AUTH_SECRET="$(node -e 'console.log(require("crypto").randomBytes(32).toString("hex"))')" AUTH_TRUST_HOST=true DATABASE_URL="" REDIS_URL="" NEXT_TELEMETRY_DISABLED=1
node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port "$PORT" > "$WORK/server.log" 2>&1 &
PID=$!
echo "Disposable admin surface test $MISHOP_ADMIN_APPEARANCE_TEST_ORIGIN $WORK"
for n in $(seq 1 60); do if grep -q 'Ready' "$WORK/server.log"; then break; fi; sleep 1; done
vpx tests/scripts/test-admin-surfaces-browser.ts || { tail -100 "$WORK/server.log"; exit 1; }
