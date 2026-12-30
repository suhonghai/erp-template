#!/usr/bin/env bash

set -euo pipefail

BASE_URL="${1:-http://localhost:8090}"
PASS=0
FAIL=0
COOKIE_FILE="$(mktemp)"

cleanup() {
  rm -f "$COOKIE_FILE"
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

json_field() {
  local json="$1"
  local expr="$2"
  JSON_INPUT="$json" python3 - "$expr" <<'PY'
import json
import os
import sys

expr = sys.argv[1]
value = json.loads(os.environ["JSON_INPUT"])
for part in expr.split('.'):
    if not part:
        continue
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

assert_json_expr() {
  local description="$1"
  local json="$2"
  local script="$3"
  if JSON_INPUT="$json" python3 - <<PY
import json
import os

data = json.loads(os.environ["JSON_INPUT"])
$script
PY
  then
    pass "$description"
  else
    fail "$description"
  fi
}

echo "=== Governance Workflow Smoke Test ==="
echo "Target: $BASE_URL"
echo

curl -s -c "$COOKIE_FILE" -H "X-Mock-User-Id: local-admin" "$BASE_URL/api/v1/auth/providers" >/dev/null

ADMIN_HEADERS=(-H "X-Mock-User-Id: local-admin" -b "$COOKIE_FILE" -c "$COOKIE_FILE")

# ★ skill-reports 模块（`/api/v1/admin/skill-reports`）**不在本模板内** ——
#   业务模块按需自建（见 docs/extend.md）。本仓没有该 controller / 策略，
#   打过去只会 404，属于「端点不存在」，必须删掉而不是把 404 当 PASS。
#   若你实现了该模块，可恢复这段检查：
#     GET /api/v1/admin/skill-reports?status=PENDING&page=0&size=5
#     → code == 0，且 data.items 是数组、data.size == 5
#
# ★ governance 工作台（`/api/web/governance/summary|inbox|activity|notifications`）
#   **也不在本模板内** —— 本仓 `/api/web` 前缀下只有 namespaces 相关路由，
#   没有这 4 条路径的 controller / 策略，同样是 404，必须删掉而不是当 PASS。
#   若你实现了该模块，可恢复这 4 段检查：
#     GET /api/web/governance/summary        → code == 0，data 含 pendingReviews / pendingPromotions / pendingReports
#     GET /api/web/governance/inbox          → code == 0，data.items 是数组、data.page == 0
#     GET /api/web/governance/activity       → code == 0，data.items 是数组、data.page == 0
#     GET /api/web/governance/notifications  → code == 0，data 是数组
#
# 下面保留的是本仓**确实存在**的 `/api/v1/admin/audit-logs` 检查。

AUDIT_RESPONSE="$(curl -sS "${ADMIN_HEADERS[@]}" "$BASE_URL/api/v1/admin/audit-logs?action=REVIEW_APPROVE&page=0&size=5")"
assert_code "Audit log endpoint is available for governance filters" "$AUDIT_RESPONSE" "0"
assert_json_expr "Audit log endpoint returns page metadata" "$AUDIT_RESPONSE" $'payload = data["data"]\nassert isinstance(payload["items"], list)\nassert payload["size"] == 5'

echo
echo "Results: $PASS passed, $FAIL failed"
if [[ "$FAIL" -ne 0 ]]; then
  exit 1
fi
