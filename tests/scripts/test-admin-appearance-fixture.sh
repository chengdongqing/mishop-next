#!/bin/bash
# Run from this repository. Only an isolated localhost synthetic fixture; never a user DB.
set -euo pipefail
if [[ "${MISHOP_ADMIN_APPEARANCE_TEST:-}" != "1" || -z "${MISHOP_TEST_BROWSER_PACKAGE:-}" ]]; then
  echo 'Set MISHOP_ADMIN_APPEARANCE_TEST=1 and MISHOP_TEST_BROWSER_PACKAGE to an installed Playwright package.json' >&2
  exit 1
fi
SRC="$(cd "$(dirname "$0")/../.." && pwd)"
WORK=$(mktemp -d /tmp/mishop-admin-appearance.XXXXXX)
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
# Mock permission/data only inside disposable copy; retain actual admin shell, controls and auth page.
python3 - <<'PY'
from pathlib import Path
p=Path('src/app/admin/layout.tsx');s=p.read_text();start=s.index('  const userId = await currentUserId();');end=s.index('  return (',start)
s=s[:start]+'''  const userId = 1;
  const permission = {name:"主题测试管理员",avatar:null,system:true,overview:true,catalog:true,orders:true,reviewReturns:true,receiveReturns:true,videos:true,reviews:true,customers:true,content:true};
  const roles: {name:string}[] = [];
'''+s[end:];p.write_text(s)
Path('src/proxy.ts').unlink()
Path('src/app/admin/(overview)/page.tsx').write_text('''"use client";
import Link from "next/link";
import { useState } from "react";
import AdminModal from "@/components/admin/admin-modal";
import Button from "@/components/ui/button";
export default function AppearanceFixture(){
 const [open,setOpen]=useState(false);
 return <div className="space-y-5">
  <h1 className="text-2xl font-semibold">主题测试示例</h1>
  <section className="rounded-xl border border-neutral-200 bg-white p-4" data-testid="surface">
    <p className="text-neutral-500" data-testid="muted">辅助文字</p>
    <div className="bg-neutral-50 p-3 rounded" data-testid="subtle">模拟表格行</div>
    <span className="bg-emerald-50 text-emerald-700 p-2" data-testid="status">已完成</span>
    <input className="border border-neutral-300 bg-white p-2" aria-label="搜索" placeholder="搜索" />
    <Button data-testid="primary">保存</Button>
  </section>
  <button type="button" onClick={()=>setOpen(true)}>打开弹窗</button>
  <AdminModal open={open} title="主题弹窗测试" onCancel={()=>setOpen(false)}><div className="bg-white">弹窗内容</div></AdminModal>
  <Link href="/appearance-shop-fixture">测试商城</Link>
 </div>
}
''')
p=Path('src/app/appearance-shop-fixture');p.mkdir();(p/'page.tsx').write_text('''import Link from "next/link";
export default function StoreFixture(){return <div className="storefront"><div data-testid="storefront-surface" className="bg-[var(--color-bg)]">商城示例</div><Link href="/admin">返回后台</Link></div>}
''')
PY
PORT=$(node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
export MISHOP_ADMIN_APPEARANCE_TEST_ORIGIN="http://127.0.0.1:$PORT" AUTH_SECRET="$(node -e 'console.log(require("crypto").randomBytes(32).toString("hex"))')" AUTH_TRUST_HOST=true DATABASE_URL="" REDIS_URL="" NEXT_TELEMETRY_DISABLED=1
node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port "$PORT" > "$WORK/server.log" 2>&1 &
PID=$!
echo "Disposable admin test $MISHOP_ADMIN_APPEARANCE_TEST_ORIGIN"
for n in $(seq 1 60); do
  if grep -q 'Ready' "$WORK/server.log"; then break; fi
  sleep 1
done
vpx tests/scripts/test-admin-appearance-browser.ts || { tail -100 "$WORK/server.log"; exit 1; }
