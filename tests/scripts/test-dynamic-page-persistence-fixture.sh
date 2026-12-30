#!/usr/bin/env bash
set -euo pipefail
[[ "${MISHOP_DYNAMIC_PAGE_DB_TEST:-}" == 1 ]] || exit 1
cd "$(dirname "$0")/../.."
TAG=mishop-dynamic-page-fixture-$$
PW=$(openssl rand -hex 12)
cleanup(){ docker rm -f "$TAG" >/dev/null 2>&1 || true; }
trap cleanup EXIT INT TERM
docker run --pull never --rm -d --name "$TAG" --memory=1g --cpus=1 --tmpfs /var/lib/mysql:rw,size=500m -e MYSQL_ROOT_PASSWORD="$PW" -e MYSQL_ROOT_HOST=% -e MYSQL_DATABASE=mishop_dynamic_page_fixture -p 127.0.0.1::3306 mysql:latest >/dev/null
for i in $(seq 1 90); do if docker exec -e MYSQL_PWD="$PW" "$TAG" mysql -uroot -e "USE mishop_dynamic_page_fixture; SELECT 1" >/dev/null 2>&1; then break; fi; sleep 1; done
PORT=$(docker port "$TAG" 3306/tcp | awk -F: '{print $NF}')
[[ "$PORT" != 3306 && -n "$PORT" ]]
export TEST_DYNAMIC_PAGE_DATABASE_URL="mysql://root:$PW@127.0.0.1:$PORT/mishop_dynamic_page_fixture"
vp test src/modules/admin/dynamic-page/persistence.test.ts

vp test src/modules/admin/editor.test.ts -t "多标签商品保存原子替换"
