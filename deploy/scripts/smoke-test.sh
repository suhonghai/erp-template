#!/usr/bin/env bash
set -euo pipefail

# ★ 前置条件：脚本用「注册新账号」跑匿名/登录态断言，最后用 **bootstrap 管理员** 登录一次。
#   管理员凭据来自环境变量，与 application.yml / compose 的 BOOTSTRAP_ADMIN_* 一一对应：
#     BOOTSTRAP_ADMIN_USERNAME（默认 admin）
#     BOOTSTRAP_ADMIN_PASSWORD（默认 ChangeMe!2026）
#   ★ 本地部署若改了密码（例：deploy/.env 里 ERP_BOOTSTRAP_ADMIN_PASSWORD=LocalDev@12345），
#     就要显式传进来，否则最后那条「Admin login」会 401：
#     BOOTSTRAP_ADMIN_PASSWORD='LocalDev@12345' bash deploy/scripts/smoke-test.sh
#   这是**凭据前置条件**，不是断言写错 —— 密码对时该 check 就是 200。
BASE_URL="${1:-http://localhost:8090}"
PASS=0
FAIL=0
COOKIE_JAR="$(mktemp)"
USERNAME="smoketest_$(date +%s)"
EMAIL="${USERNAME}@example.com"
PASSWORD="Smoke@2026"
NEW_PASSWORD="Smoke@2027"

cleanup() {
  rm -f "$COOKIE_JAR"
}

trap cleanup EXIT

check() {
  local desc="$1"
  local url="$2"
  local expected="$3"
  local status
  status="$(curl --retry 3 --retry-delay 1 --max-time 10 -s -o /dev/null -w "%{http_code}" "$url" || true)"
  if [[ "$status" == "$expected" ]]; then
    echo "PASS: $desc (HTTP $status)"
    PASS=$((PASS + 1))
  else
    echo "FAIL: $desc (expected $expected, got $status)"
    FAIL=$((FAIL + 1))
  fi
}

echo "=== Erp Smoke Test ==="
echo "Target: $BASE_URL"
echo

# ★ 下面这四条 check 都是**匿名**请求（curl 不带任何 Cookie），
#   期望值必须跟「匿名视角」下后端的真实鉴权结果对齐 —— 否则冒烟会一直挂。
check "Health endpoint" "$BASE_URL/actuator/health" "200"
# ★ 指标端点要求登录角色（SUPER_ADMIN / AUDITOR，见 RouteSecurityPolicyRegistry），
#   匿名访问必然 401 —— 这是**安全断言**（确认指标没有裸奔），不是失败。
check "Prometheus metrics (anonymous must be 401)" "$BASE_URL/actuator/prometheus" "401"
# ★ 命名空间列表是 authenticated（登录即可），匿名必然 401 —— 同样是安全断言。
check "Namespaces API (anonymous must be 401)" "$BASE_URL/api/v1/namespaces" "401"
# ★ /api/v1/auth/me 在路由上是 permitAll，但控制器在拿不到会话时抛 401。
check "Auth required" "$BASE_URL/api/v1/auth/me" "401"

curl -s -c "$COOKIE_JAR" "$BASE_URL/api/v1/auth/me" >/dev/null
CSRF_TOKEN="$(awk '$6 == "XSRF-TOKEN" { print $7 }' "$COOKIE_JAR" | tail -n 1)"

REGISTER_STATUS="$(curl --max-time 10 -s -o /dev/null -w "%{http_code}" \
  -X POST "$BASE_URL/api/v1/auth/local/register" \
  -b "$COOKIE_JAR" \
  -c "$COOKIE_JAR" \
  -H "X-XSRF-TOKEN: $CSRF_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"$USERNAME\",\"password\":\"$PASSWORD\",\"email\":\"$EMAIL\"}" || true)"
if [[ "$REGISTER_STATUS" == "200" ]]; then
  echo "PASS: Register (HTTP $REGISTER_STATUS)"
  PASS=$((PASS + 1))
else
  echo "FAIL: Register (got $REGISTER_STATUS)"
  FAIL=$((FAIL + 1))
fi

AUTH_ME_STATUS="$(curl --max-time 10 -s -o /dev/null -w "%{http_code}" -b "$COOKIE_JAR" "$BASE_URL/api/v1/auth/me" || true)"
if [[ "$AUTH_ME_STATUS" == "200" ]]; then
  echo "PASS: Auth me with session (HTTP $AUTH_ME_STATUS)"
  PASS=$((PASS + 1))
else
  echo "FAIL: Auth me with session (got $AUTH_ME_STATUS)"
  FAIL=$((FAIL + 1))
fi

CHANGE_PASSWORD_STATUS="$(curl --max-time 10 -s -o /dev/null -w "%{http_code}" \
  -X POST "$BASE_URL/api/v1/auth/local/change-password" \
  -b "$COOKIE_JAR" \
  -H "X-XSRF-TOKEN: $CSRF_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"currentPassword\":\"$PASSWORD\",\"newPassword\":\"$NEW_PASSWORD\"}" || true)"
if [[ "$CHANGE_PASSWORD_STATUS" == "200" ]]; then
  echo "PASS: Change password (HTTP $CHANGE_PASSWORD_STATUS)"
  PASS=$((PASS + 1))
else
  echo "FAIL: Change password (got $CHANGE_PASSWORD_STATUS)"
  FAIL=$((FAIL + 1))
fi

LOGOUT_STATUS="$(curl --max-time 10 -s -o /dev/null -w "%{http_code}" \
  -X POST "$BASE_URL/api/v1/auth/logout" \
  -b "$COOKIE_JAR" \
  -c "$COOKIE_JAR" \
  -H "X-XSRF-TOKEN: $CSRF_TOKEN" || true)"
if [[ "$LOGOUT_STATUS" == "302" || "$LOGOUT_STATUS" == "200" || "$LOGOUT_STATUS" == "204" ]]; then
  echo "PASS: Logout (HTTP $LOGOUT_STATUS)"
  PASS=$((PASS + 1))
else
  echo "FAIL: Logout (got $LOGOUT_STATUS)"
  FAIL=$((FAIL + 1))
fi

POST_LOGOUT_STATUS="$(curl --max-time 10 -s -o /dev/null -w "%{http_code}" -b "$COOKIE_JAR" "$BASE_URL/api/v1/auth/me" || true)"
if [[ "$POST_LOGOUT_STATUS" == "401" ]]; then
  echo "PASS: Auth me after logout (HTTP $POST_LOGOUT_STATUS)"
  PASS=$((PASS + 1))
else
  echo "FAIL: Auth me after logout (got $POST_LOGOUT_STATUS)"
  FAIL=$((FAIL + 1))
fi

# ---- Admin session (bootstrap admin login) ----
ADMIN_USERNAME="${BOOTSTRAP_ADMIN_USERNAME:-admin}"
ADMIN_PASSWORD="${BOOTSTRAP_ADMIN_PASSWORD:-ChangeMe!2026}"
ADMIN_COOKIE_JAR="$(mktemp)"

cleanup_admin() {
  rm -f "$ADMIN_COOKIE_JAR"
}
trap 'cleanup; cleanup_admin' EXIT

# Get CSRF token for admin session
curl -s -c "$ADMIN_COOKIE_JAR" "$BASE_URL/api/v1/auth/me" >/dev/null
ADMIN_CSRF="$(awk '$6 == "XSRF-TOKEN" { print $7 }' "$ADMIN_COOKIE_JAR" | tail -n 1)"

# Login as admin
ADMIN_LOGIN_STATUS="$(curl --max-time 10 -s -o /dev/null -w "%{http_code}" \
  -X POST "$BASE_URL/api/v1/auth/local/login" \
  -b "$ADMIN_COOKIE_JAR" \
  -c "$ADMIN_COOKIE_JAR" \
  -H "X-XSRF-TOKEN: $ADMIN_CSRF" \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"$ADMIN_USERNAME\",\"password\":\"$ADMIN_PASSWORD\"}" || true)"
if [[ "$ADMIN_LOGIN_STATUS" == "200" ]]; then
  echo "PASS: Admin login (HTTP $ADMIN_LOGIN_STATUS)"
  PASS=$((PASS + 1))
else
  echo "FAIL: Admin login (got $ADMIN_LOGIN_STATUS)"
  FAIL=$((FAIL + 1))
fi

# ---- Label Management (requires admin) ----
# ★ labels 模块（`/api/v1/admin/labels`、`/api/v1/labels`）**不在本模板内** ——
#   业务模块按需自建（见 docs/extend.md）。本模板不含该 controller / 策略，
#   这几条检查打过去只会得到 404，属于「端点不存在」，必须删掉而不是把 404 当 PASS。
#   若你实现了该模块，可恢复这段检查：
#     1) POST   /api/v1/admin/labels            创建 label 定义（需 SUPER_ADMIN，body 含 slug/type/visibleInFilter/sortOrder/translations）
#     2) GET    /api/v1/admin/labels            列 label 定义（需 SUPER_ADMIN）
#     3) GET    /api/v1/labels                  列可见 label（登录即可）
#     4) DELETE /api/v1/admin/labels/{slug}     删 label 清理（需 SUPER_ADMIN，200/204）
#   恢复时还要把变量定义加回来：LABEL_SLUG="smoke-label-$(date +%s)"（第 4 条按 slug 删除）。
#   下面保留下来的「Admin login」检查与 labels 无关，仍覆盖管理员登录路径。

echo
echo "Results: $PASS passed, $FAIL failed"
if [[ "$FAIL" -ne 0 ]]; then
  exit 1
fi
