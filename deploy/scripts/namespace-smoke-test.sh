#!/usr/bin/env bash

set -euo pipefail

BASE_URL="${1:-http://localhost:8090}"
PASS=0
FAIL=0
CREATOR_COOKIE="$(mktemp)"
OTHER_COOKIE="$(mktemp)"
SLUG="nsmoke$(date +%s)"

cleanup() {
  rm -f "$CREATOR_COOKIE" "$OTHER_COOKIE"
}

trap cleanup EXIT

pass() {
  echo "PASS: $1"
  PASS=$((PASS + 1))
}

fail() {
  echo "FAIL: $1"
  FAIL=$((FAIL + 1))
}

csrf_token() {
  local cookie_file="$1"
  awk '$6 == "XSRF-TOKEN" { print $7 }' "$cookie_file" | tail -n 1
}

bootstrap_csrf() {
  local cookie_file="$1"
  local user_id="$2"
  curl -s -c "$cookie_file" -H "X-Mock-User-Id: $user_id" "$BASE_URL/api/v1/auth/providers" >/dev/null
}

json_field() {
  local json="$1"
  local expr="$2"
  JSON_INPUT="$json" python3 - "$expr" <<'PY'
import json
import os
import sys

expr = sys.argv[1]
data = json.loads(os.environ["JSON_INPUT"])
value = data
for part in expr.split('.'):
    if part.isdigit():
        value = value[int(part)]
    else:
        value = value[part]
if isinstance(value, (dict, list)):
    print(json.dumps(value, ensure_ascii=False))
else:
    print(value)
PY
}

assert_code() {
  local description="$1"
  local json="$2"
  local expected="$3"
  local actual
  actual="$(json_field "$json" "code")"
  if [[ "$actual" == "$expected" ]]; then
    pass "$description"
  else
    fail "$description (expected code $expected, got $actual)"
  fi
}

# ★ 身份映射说明（与上游 skillhub 脚本不同，是本模板的必要修正）：
#   上游脚本让「普通用户」local-user 建命名空间，但本仓 **创建命名空间要求平台角色
#   SUPER_ADMIN**（见 NamespacePortalCommandAppService#canCreateNamespace），
#   而本仓种子（V2__seed_data.sql）与 LocalDevDataInitializer **只给 local-admin 绑
#   SUPER_ADMIN** —— 用 local-user 建必然 403。
#   所以这里让 SUPER_ADMIN 身份（local-admin）当「命名空间拥有者」，另一个身份
#   （local-user）当「无关用户 / 后加入的管理员」，脚本语义不变。
CREATOR_HEADERS=(-H "X-Mock-User-Id: local-admin" -b "$CREATOR_COOKIE" -c "$CREATOR_COOKIE")
OTHER_HEADERS=(-H "X-Mock-User-Id: local-user" -b "$OTHER_COOKIE" -c "$OTHER_COOKIE")

echo "=== Namespace Workflow Smoke Test ==="
echo "Target: $BASE_URL"
echo "Slug:   $SLUG"
echo

bootstrap_csrf "$CREATOR_COOKIE" "local-admin"
bootstrap_csrf "$OTHER_COOKIE" "local-user"

CREATOR_CSRF="$(csrf_token "$CREATOR_COOKIE")"
OTHER_CSRF="$(csrf_token "$OTHER_COOKIE")"

if [[ -z "$CREATOR_CSRF" || -z "$OTHER_CSRF" ]]; then
  echo "Could not bootstrap CSRF tokens"
  exit 1
fi

CREATE_RESPONSE="$(curl -sS "${CREATOR_HEADERS[@]}" \
  -H "X-XSRF-TOKEN: $CREATOR_CSRF" \
  -H "Content-Type: application/json" \
  -X POST "$BASE_URL/api/web/namespaces" \
  -d "{\"slug\":\"$SLUG\",\"displayName\":\"Namespace Smoke $SLUG\",\"description\":\"namespace workflow smoke test\"}")"
assert_code "Owner can create namespace" "$CREATE_RESPONSE" "0"

MINE_RESPONSE="$(curl -sS "${CREATOR_HEADERS[@]}" "$BASE_URL/api/web/me/namespaces")"
assert_code "Owner can list my namespaces" "$MINE_RESPONSE" "0"
if JSON_INPUT="$MINE_RESPONSE" python3 - "$SLUG" <<'PY'
import json
import os
import sys
slug = sys.argv[1]
data = json.loads(os.environ["JSON_INPUT"])
items = data["data"]
match = next((item for item in items if item["slug"] == slug), None)
if not match:
    raise SystemExit(1)
if match["currentUserRole"] != "OWNER":
    raise SystemExit(2)
if match["status"] != "ACTIVE":
    raise SystemExit(3)
PY
then
  pass "Created namespace shows up as ACTIVE owner namespace"
else
  fail "Created namespace should appear in owner namespace list with OWNER role"
fi

ADMIN_MINE_RESPONSE="$(curl -sS "${OTHER_HEADERS[@]}" "$BASE_URL/api/web/me/namespaces")"
assert_code "Other user can list my namespaces" "$ADMIN_MINE_RESPONSE" "0"
if JSON_INPUT="$ADMIN_MINE_RESPONSE" python3 - "$SLUG" <<'PY'
import json
import os
import sys
slug = sys.argv[1]
data = json.loads(os.environ["JSON_INPUT"])
items = data["data"]
raise SystemExit(0 if all(item["slug"] != slug for item in items) else 1)
PY
then
  pass "Namespace is not visible to unrelated users in my namespaces"
else
  fail "Unrelated user should not see team namespace in my namespaces"
fi

FREEZE_FORBIDDEN_RESPONSE="$(curl -sS "${OTHER_HEADERS[@]}" \
  -H "X-XSRF-TOKEN: $OTHER_CSRF" \
  -X POST "$BASE_URL/api/web/namespaces/$SLUG/freeze")"
assert_code "Unrelated user cannot freeze namespace" "$FREEZE_FORBIDDEN_RESPONSE" "403"

CANDIDATES_RESPONSE="$(curl -sS "${CREATOR_HEADERS[@]}" "$BASE_URL/api/web/namespaces/$SLUG/member-candidates?search=local")"
assert_code "Owner can search namespace member candidates" "$CANDIDATES_RESPONSE" "0"
if JSON_INPUT="$CANDIDATES_RESPONSE" python3 - <<'PY'
import json
import os
import sys
data = json.loads(os.environ["JSON_INPUT"])
ids = {item["userId"] for item in data["data"]}
raise SystemExit(0 if "local-user" in ids else 1)
PY
then
  pass "Candidate search returns local-user"
else
  fail "Candidate search should include local-user"
fi

ADD_MEMBER_RESPONSE="$(curl -sS "${CREATOR_HEADERS[@]}" \
  -H "X-XSRF-TOKEN: $CREATOR_CSRF" \
  -H "Content-Type: application/json" \
  -X POST "$BASE_URL/api/web/namespaces/$SLUG/members" \
  -d '{"userId":"local-user","role":"MEMBER"}')"
assert_code "Owner can add namespace members" "$ADD_MEMBER_RESPONSE" "0"

MEMBERS_RESPONSE="$(curl -sS "${CREATOR_HEADERS[@]}" "$BASE_URL/api/web/namespaces/$SLUG/members")"
assert_code "Owner can list namespace members" "$MEMBERS_RESPONSE" "0"
if JSON_INPUT="$MEMBERS_RESPONSE" python3 - <<'PY'
import json
import os
import sys
data = json.loads(os.environ["JSON_INPUT"])
items = data["data"]["items"]
ids = {item["userId"] for item in items}
raise SystemExit(0 if {"local-user", "local-admin"}.issubset(ids) else 1)
PY
then
  pass "Member list shows owner and invited admin user"
else
  fail "Member list should contain owner and invited user"
fi

# ★ reviews 模块（`/api/web/reviews`）**不在本模板内** ——
#   本仓没有 reviews 的 controller / 策略，打过去只会得到 404，
#   属于「端点不存在」，必须删掉而不是把 404 当 PASS。
#   若你实现了该模块，可恢复这段检查：
#     GET /api/web/reviews?status=PENDING&namespaceId=$NAMESPACE_ID → code == 0
#   恢复时也要把 NAMESPACE_ID 的赋值加回来（namespace 创建响应里的 data.id）。
#   下面保留的都是本仓**确实存在**的 `/api/web/namespaces*` 与 `/api/web/me/namespaces` 检查。

PROMOTE_RESPONSE="$(curl -sS "${CREATOR_HEADERS[@]}" \
  -H "X-XSRF-TOKEN: $CREATOR_CSRF" \
  -H "Content-Type: application/json" \
  -X PUT "$BASE_URL/api/web/namespaces/$SLUG/members/local-user/role" \
  -d '{"role":"ADMIN"}')"
assert_code "Owner can promote member to admin" "$PROMOTE_RESPONSE" "0"

ADMIN_FREEZE_RESPONSE="$(curl -sS "${OTHER_HEADERS[@]}" \
  -H "X-XSRF-TOKEN: $OTHER_CSRF" \
  -X POST "$BASE_URL/api/web/namespaces/$SLUG/freeze")"
assert_code "Namespace admin can freeze namespace" "$ADMIN_FREEZE_RESPONSE" "0"
if [[ "$(json_field "$ADMIN_FREEZE_RESPONSE" "data.status")" == "FROZEN" ]]; then
  pass "Freeze changes namespace status to FROZEN"
else
  fail "Freeze should set namespace status to FROZEN"
fi

ADD_WHILE_FROZEN_RESPONSE="$(curl -sS "${CREATOR_HEADERS[@]}" \
  -H "X-XSRF-TOKEN: $CREATOR_CSRF" \
  -H "Content-Type: application/json" \
  -X POST "$BASE_URL/api/web/namespaces/$SLUG/members" \
  -d '{"userId":"local-user","role":"MEMBER"}')"
assert_code "Frozen namespace rejects member mutation" "$ADD_WHILE_FROZEN_RESPONSE" "400"

ADMIN_UNFREEZE_RESPONSE="$(curl -sS "${OTHER_HEADERS[@]}" \
  -H "X-XSRF-TOKEN: $OTHER_CSRF" \
  -X POST "$BASE_URL/api/web/namespaces/$SLUG/unfreeze")"
assert_code "Namespace admin can unfreeze namespace" "$ADMIN_UNFREEZE_RESPONSE" "0"

ADMIN_ARCHIVE_RESPONSE="$(curl -sS "${OTHER_HEADERS[@]}" \
  -H "X-XSRF-TOKEN: $OTHER_CSRF" \
  -H "Content-Type: application/json" \
  -X POST "$BASE_URL/api/web/namespaces/$SLUG/archive" \
  -d '{"reason":"smoke"}')"
assert_code "Namespace admin cannot archive namespace" "$ADMIN_ARCHIVE_RESPONSE" "403"

OWNER_ARCHIVE_RESPONSE="$(curl -sS "${CREATOR_HEADERS[@]}" \
  -H "X-XSRF-TOKEN: $CREATOR_CSRF" \
  -H "Content-Type: application/json" \
  -X POST "$BASE_URL/api/web/namespaces/$SLUG/archive" \
  -d '{"reason":"smoke"}')"
assert_code "Owner can archive namespace" "$OWNER_ARCHIVE_RESPONSE" "0"
if [[ "$(json_field "$OWNER_ARCHIVE_RESPONSE" "data.status")" == "ARCHIVED" ]]; then
  pass "Archive changes namespace status to ARCHIVED"
else
  fail "Archive should set namespace status to ARCHIVED"
fi

OWNER_RESTORE_RESPONSE="$(curl -sS "${CREATOR_HEADERS[@]}" \
  -H "X-XSRF-TOKEN: $CREATOR_CSRF" \
  -X POST "$BASE_URL/api/web/namespaces/$SLUG/restore")"
assert_code "Owner can restore archived namespace" "$OWNER_RESTORE_RESPONSE" "0"
if [[ "$(json_field "$OWNER_RESTORE_RESPONSE" "data.status")" == "ACTIVE" ]]; then
  pass "Restore changes namespace status back to ACTIVE"
else
  fail "Restore should set namespace status back to ACTIVE"
fi

REMOVE_MEMBER_RESPONSE="$(curl -sS "${CREATOR_HEADERS[@]}" \
  -H "X-XSRF-TOKEN: $CREATOR_CSRF" \
  -X DELETE "$BASE_URL/api/web/namespaces/$SLUG/members/local-user")"
assert_code "Owner can remove namespace admin" "$REMOVE_MEMBER_RESPONSE" "0"

echo
echo "Results: $PASS passed, $FAIL failed"
if [[ "$FAIL" -ne 0 ]]; then
  exit 1
fi
