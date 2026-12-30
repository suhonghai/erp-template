#!/usr/bin/env bash

set -euo pipefail

BASE_URL="${1:-http://localhost:8090}"
PASS=0
FAIL=0
USER_COOKIE="$(mktemp)"
ADMIN_COOKIE="$(mktemp)"
SLUG="psmoke$(date +%s)"

cleanup() {
  rm -f "$USER_COOKIE" "$ADMIN_COOKIE"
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
value = json.loads(os.environ["JSON_INPUT"])
for part in expr.split("."):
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

echo "=== Promotion Workflow Smoke Test ==="
echo "Target: $BASE_URL"
echo "Slug:   $SLUG"
echo

bootstrap_csrf "$USER_COOKIE" "local-user"
bootstrap_csrf "$ADMIN_COOKIE" "local-admin"

USER_CSRF="$(csrf_token "$USER_COOKIE")"
ADMIN_CSRF="$(csrf_token "$ADMIN_COOKIE")"

if [[ -z "$USER_CSRF" || -z "$ADMIN_CSRF" ]]; then
  echo "Could not bootstrap CSRF tokens"
  exit 1
fi

GLOBAL_RESPONSE="$(curl -sS -H "X-Mock-User-Id: local-user" -b "$USER_COOKIE" -c "$USER_COOKIE" \
  "$BASE_URL/api/web/namespaces/global")"
assert_code "Global namespace detail is available" "$GLOBAL_RESPONSE" "0"

# ★ 建命名空间要用 **平台角色 SUPER_ADMIN** 的身份（NamespacePortalCommandAppService
#   #canCreateNamespace），而本仓种子只给 local-admin 绑 SUPER_ADMIN ——
#   用 local-user 建必然 403，所以这里用 local-admin 建。
CREATE_NAMESPACE_RESPONSE="$(curl -sS -H "X-Mock-User-Id: local-admin" -b "$ADMIN_COOKIE" -c "$ADMIN_COOKIE" \
  -H "X-XSRF-TOKEN: $ADMIN_CSRF" \
  -H "Content-Type: application/json" \
  -X POST "$BASE_URL/api/web/namespaces" \
  -d "{\"slug\":\"$SLUG\",\"displayName\":\"Promotion Smoke $SLUG\",\"description\":\"promotion smoke test\"}")"
assert_code "Owner can create promotion smoke namespace" "$CREATE_NAMESPACE_RESPONSE" "0"

# ★ 本脚本原本覆盖的是「技能 → 审核 → 晋升」工作流，但 **skills / reviews / promotions
#   三个模块都不在本模板内** —— 本仓没有它们的 controller / 策略，打过去只会得到 404，
#   属于「端点不存在」，必须删掉而不是把 404 当 PASS。
#   业务模块按需自建（见 docs/extend.md）。若你实现了这些模块，可恢复下面这些检查：
#     1) POST  /api/web/skills/{slug}/publish        发布团队技能（multipart，file+visibility）→ data.skillId / data.slug
#     2) GET   /api/web/reviews?status=PENDING&namespaceId={id}   列待审 → data.items.0.id
#     3) POST  /api/web/reviews/{id}/approve         审核通过（body {"comment":"ok"}）→ code == 0
#     4) GET   /api/web/skills/{slug}/{skillSlug}    技能详情 → data.latestVersionId / data.canSubmitPromotion
#     5) GET   /api/web/me/skills                    我的技能列表 → data[].id / latestVersionId / canSubmitPromotion
#     6) POST  /api/web/promotions                   提交晋升（body sourceSkillId/sourceVersionId/targetNamespaceId）→ code == 0
#     7) GET   /api/web/promotions?status=PENDING    列待晋升 → data.items[].sourceSkillId
#   恢复时还要把对应的中间变量加回来：SKILL_ID / SKILL_SLUG / REVIEW_ID / VERSION_ID /
#   GLOBAL_NAMESPACE_ID / NAMESPACE_ID，以及发布用的 SKILL.md 打包（zip）步骤。
#   下面保留的是本仓**确实存在**的 `/api/web/namespaces*` 检查。

echo
echo "Results: $PASS passed, $FAIL failed"
if [[ "$FAIL" -ne 0 ]]; then
  exit 1
fi
