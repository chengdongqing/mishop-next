#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
source tests/scripts/legacy-migration-fixture.sh
TAG="mishop-auth-fixture-$$"
DB="${TAG}-mysql"; REDIS="${TAG}-redis"
PW="$(openssl rand -hex 12)"
cleanup(){ docker rm -f "$DB" "$REDIS" >/dev/null 2>&1 || true; }
trap cleanup EXIT
docker run --pull never --rm -d --name "$DB" --memory=1g --cpus=1.5 --tmpfs /var/lib/mysql:rw,size=600m -e MYSQL_ROOT_PASSWORD="$PW" -e MYSQL_ROOT_HOST=% -e MYSQL_DATABASE=mishop_test -p 127.0.0.1::3306 mysql:latest >/dev/null
docker run --pull never --rm -d --name "$REDIS" --memory=128m --cpus=.5 -p 127.0.0.1::6379 redis:latest >/dev/null
for attempt in $(seq 1 90); do
  if docker exec -e MYSQL_PWD="$PW" "$DB" mysql -h127.0.0.1 -uroot -e "SELECT 1" >/dev/null 2>&1; then break; fi
  sleep 1
done
MYSQL=(docker exec -e MYSQL_PWD="$PW" -i "$DB" mysql -uroot mishop_test)
"${MYSQL[@]}" <<'SQL'
CREATE TABLE users(id INT AUTO_INCREMENT PRIMARY KEY, phone VARCHAR(11) NOT NULL UNIQUE, password VARCHAR(255) NOT NULL, email VARCHAR(50) UNIQUE, name VARCHAR(255), enabled BOOLEAN NOT NULL DEFAULT TRUE, session_version INT NOT NULL DEFAULT 1,analytics_opt_in BOOLEAN NOT NULL DEFAULT FALSE,avatar_url VARCHAR(255),gender VARCHAR(10),created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
INSERT INTO users(id,phone,password,email) VALUES(17,'13800000001','hash-preserved',NULL),(42,'13800000002','hash-preserved2','old@example.invalid');
SQL
before=$("${MYSQL[@]}" -NBe 'SELECT SHA2(GROUP_CONCAT(CONCAT_WS("|", id,phone,password,IFNULL(email,"NULL")) ORDER BY id),256) FROM users')
legacy_migration 033-email-identity.sql | "${MYSQL[@]}"
after=$("${MYSQL[@]}" -NBe 'SELECT SHA2(GROUP_CONCAT(CONCAT_WS("|", id,phone,password,IFNULL(email,"NULL")) ORDER BY id),256) FROM users')
test "$before" = "$after"
"${MYSQL[@]}" <<'SQL'
INSERT INTO users(email,email_verified_at) VALUES('fresh@example.invalid',NOW()),('fresh2@example.invalid',NOW());
INSERT INTO users(phone,password,email) VALUES(NULL,NULL,NULL),(NULL,NULL,NULL);
INSERT INTO oauth_accounts SELECT 'github','1234',MAX(id) FROM users;
SQL
if "${MYSQL[@]}" -e "INSERT INTO oauth_accounts SELECT 'github','1234',MIN(id) FROM users" >/dev/null 2>&1; then exit 1; fi
legacy_migration 035-login-device-sessions.sql | "${MYSQL[@]}"
echo "migration: existing ids & credential/email values unchanged; nullable identities and unique provider verified"
DBPORT="$(docker port "$DB" 3306/tcp | sed 's/.*://')"
REDISPORT="$(docker port "$REDIS" 6379/tcp | sed 's/.*://')"
MISHOP_AUTH_FIXTURE=1 TEST_DATABASE_URL="mysql://root:$PW@127.0.0.1:$DBPORT/mishop_test" TEST_REDIS_URL="redis://127.0.0.1:$REDISPORT" node_modules/.bin/vp test src/modules/auth/device-sessions.integration.test.ts src/modules/auth/social-link.integration.test.ts src/modules/auth/china-state.integration.test.ts src/modules/auth/china-oauth.test.ts src/modules/auth/github.integration.test.ts src/modules/auth/session.integration.test.ts src/modules/auth/verification-code.test.ts src/modules/auth/mail.test.ts src/modules/admin/customer-status.test.ts
