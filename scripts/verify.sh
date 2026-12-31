#!/usr/bin/env bash
# ★ 一条命令验收整个框架
#
# 用法：
#   bash scripts/verify.sh              # 全量（后端测试 + 数据库 + 接口 + 前端构建）
#   bash scripts/verify.sh backend      # 只跑后端编译与测试
#   bash scripts/verify.sh db           # 只验证 Flyway 迁移与关键表
#   bash scripts/verify.sh api          # 只跑接口冒烟（需要服务已启动）
#   bash scripts/verify.sh frontend     # 只跑前端构建
#
# 环境变量：
#   ERP_BASE_URL  后端地址，默认 http://localhost:8093
#   ERP_ADMIN_USER / ERP_ADMIN_PASSWORD  管理员账号，默认从 deploy/.env 读
#
# 退出码：0 = 全通过；非 0 = 有失败项（脚本会跑完所有项再汇总）

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SCOPE="${1:-all}"
BASE_URL="${ERP_BASE_URL:-http://localhost:8093}"
# ★ 与 deploy.sh / backup.sh 对齐：支持 --env 指定的环境文件（deploy.sh 会导出 ERP_ENV_FILE）
ENV_FILE="${ERP_ENV_FILE:-$ROOT/deploy/.env}"
COMPOSE="docker compose --env-file $ENV_FILE -f deploy/docker-compose.release.yml"
PG_CONTAINER="${ERP_PG_CONTAINER:-deploy-postgres-1}"
DB_NAME="${ERP_DB_NAME:-erp}"
DB_USER="${ERP_DB_USER:-erp}"

PASS=0
FAIL=0
FAILED_ITEMS=()

ok()   { printf '  \033[32m✓\033[0m %s\n' "$1"; PASS=$((PASS+1)); }
bad()  { printf '  \033[31m✗\033[0m %s\n' "$1"; FAIL=$((FAIL+1)); FAILED_ITEMS+=("$1"); }
skip() { printf '  \033[33m-\033[0m %s\n' "$1"; }
head_() { printf '\n\033[1m%s\033[0m\n' "$1"; }

psql_() { docker exec "$PG_CONTAINER" psql -U "$DB_USER" -d "$DB_NAME" -tAc "$1" 2>/dev/null; }

# env_value <KEY> [默认值] —— 从 ERP_ENV_FILE 里读值（不 source，和 _common.sh 的 env_get 同一口径）
env_value() {
  local key="$1" default="${2:-}" val=""
  if [ -f "$ENV_FILE" ]; then
    val=$(grep -E "^[[:space:]]*${key}=" "$ENV_FILE" 2>/dev/null | tail -n 1 | cut -d= -f2- || true)
    val="${val%$'\r'}"
    val=$(printf '%s' "$val" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'\$//")
  fi
  if [ -n "$val" ]; then printf '%s' "$val"; else printf '%s' "$default"; fi
}

# ---------------------------------------------------------------- 后端
run_backend() {
  head_ "1. 后端编译与测试"
  cd "$ROOT/backend" || return
  if ./mvnw -q -DskipTests clean package >/tmp/erp-build.log 2>&1; then
    ok "mvn package 编译通过"
  else
    bad "mvn package 编译失败（详见 /tmp/erp-build.log）"
    tail -20 /tmp/erp-build.log
    return
  fi
  if ./mvnw -q test >/tmp/erp-test.log 2>&1; then
    ok "mvn test 全部通过"
  else
    bad "mvn test 有失败（详见 /tmp/erp-test.log）"
    grep -E "Tests run:.*(Failures: [1-9]|Errors: [1-9])" /tmp/erp-test.log | head -10
  fi
  cd "$ROOT" || return
}

# ------------------------------------------------------------ 数据库
run_db() {
  head_ "2. Flyway 迁移"
  local failed applied maxv
  failed=$(psql_ "SELECT count(*) FROM flyway_schema_history WHERE NOT success")
  applied=$(psql_ "SELECT count(*) FROM flyway_schema_history WHERE success")
  maxv=$(psql_ "SELECT max(version::int) FROM flyway_schema_history WHERE success")
  if [ -z "$applied" ]; then
    bad "连不上数据库（容器 ${PG_CONTAINER}）"
    return
  fi
  [ "${failed:-1}" = "0" ] && ok "Flyway 无失败迁移（已应用 $applied 个，最高 V${maxv}）" \
                            || bad "Flyway 有 $failed 个失败迁移"

  head_ "3. 关键表"
  local missing=0
  for t in user_account role permission sys_menu sys_role_menu \
           sys_attachment audit_log local_credential identity_binding api_token \
           user_role_binding role_permission namespace namespace_member notification \
           notification_preference idempotency_record profile_change_request \
           password_reset_request account_merge_request; do
    exists=$(psql_ "SELECT count(*) FROM information_schema.tables WHERE table_name='$t'")
    if [ "${exists:-0}" != "1" ]; then
      bad "缺表：$t"
      missing=$((missing+1))
    fi
  done
  [ "$missing" = "0" ] && ok "核心表齐全（模板底座必备）"
}

# ---------------------------------------------------------------- 接口
run_api() {
  head_ "5. 接口冒烟（${BASE_URL}）"

  local user pass captcha_env
  user="${ERP_ADMIN_USER:-$(env_value ERP_BOOTSTRAP_ADMIN_USERNAME)}"
  pass="${ERP_ADMIN_PASSWORD:-$(env_value ERP_BOOTSTRAP_ADMIN_PASSWORD)}"
  captcha_env="$(env_value ERP_AUTH_CAPTCHA_ENABLED true)"

  # ★ 生产发布配置强制开启图形验证码（validate-release-config.sh 会拒绝 false）——
  #   脚本拿不到验证码，没法自动登录，只能验证「服务已起来 + 验证码端点正常」，
  #   然后跳过登录后的鉴权冒烟并明确提示人工在浏览器登录验收。
  #   以前这里只 warn 然后硬登录 → 登录 400 → deploy.sh 验收步骤必挂。
  if [ "$captcha_env" != "false" ]; then
    local health_code captcha_resp
    health_code=$(curl -s -o /dev/null -w '%{http_code}' "$BASE_URL/actuator/health")
    if [ "$health_code" = "200" ]; then
      ok "GET /actuator/health → 200"
    else
      bad "GET /actuator/health → ${health_code}"
    fi
    captcha_resp=$(curl -s "$BASE_URL/api/v1/auth/captcha")
    if python3 -c '
import json, sys
d = json.load(sys.stdin)
assert d.get("code") == 0
data = d.get("data") or {}
assert data.get("captchaId") or data.get("image")
' <<< "$captcha_resp" 2>/dev/null; then
      ok "GET /api/v1/auth/captcha → code 0（验证码接口正常）"
    else
      bad "GET /api/v1/auth/captcha 返回异常"
    fi
    skip "ERP_AUTH_CAPTCHA_ENABLED=${captcha_env}：已开启图形验证码，无法自动登录 —— 登录后的鉴权冒烟请用浏览器打开部署地址，以管理员账号手动验收（或本地验证时设 ERP_AUTH_CAPTCHA_ENABLED=false 重启后端后重跑 verify.sh api）"
    return
  fi

  if [ -z "$user" ]; then
    skip "找不到管理员账号，跳过接口测试"
    return
  fi

  local cookie=/tmp/erp-verify-cookie
  rm -f "$cookie"
  local code
  code=$(curl -s -o /tmp/erp-verify-login.json -w '%{http_code}' -c "$cookie" \
    -X POST "$BASE_URL/api/v1/auth/local/login" \
    -H 'Content-Type: application/json' \
    -d "{\"username\":\"$user\",\"password\":\"$pass\"}")
  if [ "$code" = "200" ]; then ok "登录 200"; else bad "登录返回 $code（若已启用图形验证码，请在 deploy/.env 里设 ERP_AUTH_CAPTCHA_ENABLED=false 后重启后端）"; return; fi

  # CSRF 双提交：首次 GET /auth/me 会写回 XSRF-TOKEN cookie；后续非安全方法要带 X-XSRF-TOKEN 头
  curl -s -b "$cookie" -c "$cookie" -o /dev/null "$BASE_URL/api/v1/auth/me" || true
  local xsrf
  xsrf=$(awk '$6 == "XSRF-TOKEN" { print $7 }' "$cookie" | tail -1)

  # 登录响应里必须带权限码（前端页面/按钮鉴权依赖它）
  local perm_count
  perm_count=$(python3 -c "
import json
try:
    d=json.load(open('/tmp/erp-verify-login.json'))['data']
    print(len(d.get('permissions') or []))
except Exception:
    print(-1)
" 2>/dev/null)
  if [ "${perm_count:-0}" -gt 0 ] 2>/dev/null; then
    ok "/auth 响应含权限码（$perm_count 个）"
  else
    bad "/auth 响应缺少 permissions 字段"
  fi

  local ep c
  for ep in \
    "/api/v1/auth/me" \
    "/api/v1/auth/menu" \
    "/api/v1/admin/menus/tree" \
    "/api/v1/admin/users?page=0&size=5" \
    "/api/v1/admin/roles?page=0&size=5" \
    "/api/v1/admin/permissions"; do
    c=$(curl -s -b "$cookie" -o /dev/null -w '%{http_code}' "$BASE_URL$ep")
    case "$c" in
      200) ok "GET $ep → 200" ;;
      401) bad "GET $ep → 401（Session 失效）" ;;
      *)   bad "GET $ep → $c" ;;
    esac
  done

  # ★ 已删除的业务模块：接口必须返回 404（确认真的删干净了，不是只删了菜单）
  head_ "5b. 已删模块的接口应不可达（404）"
  for ep in \
    "/api/v1/admin/dicts" \
    "/api/v1/admin/dict-items" \
    "/api/v1/admin/configs" \
    "/api/v1/admin/notices" \
    "/api/v1/admin/depts/tree" \
    "/api/v1/admin/posts" \
    "/api/v1/admin/md/partners" \
    "/api/v1/admin/documents" \
    "/api/v1/admin/document-sequences" \
    "/api/v1/admin/approval-templates" \
    "/api/v1/admin/approval-instances" \
    "/api/v1/admin/approval-tasks"; do
    c=$(curl -s -b "$cookie" -o /dev/null -w '%{http_code}' "$BASE_URL$ep")
    if [ "$c" = "404" ]; then
      ok "GET $ep → 404（已删除）"
    else
      bad "GET $ep → ${c}（应该是 404，说明没删干净）"
    fi
  done

  # 附件上传 → 下载
  echo "erp verify $(date +%s)" > /tmp/erp-verify.txt
  local att_id
  att_id=$(curl -s -b "$cookie" -H "X-XSRF-TOKEN: $xsrf" -F "file=@/tmp/erp-verify.txt;type=text/plain" \
    "$BASE_URL/api/v1/attachments" | python3 -c "
import json,sys
try:
    print(json.load(sys.stdin)['data']['id'])
except Exception:
    print('')
" 2>/dev/null)
  if [ -n "$att_id" ]; then
    c=$(curl -s -b "$cookie" -o /dev/null -w '%{http_code}' "$BASE_URL/api/v1/attachments/$att_id")
    [ "$c" = "200" ] && ok "附件上传/下载 200" || bad "附件下载返回 $c"
  else
    bad "附件上传失败"
  fi
}

# ---------------------------------------------------------------- 前端
run_frontend() {
  head_ "6. 前端构建"
  cd "$ROOT/frontend" || return
  if pnpm build >/tmp/erp-vite.log 2>&1; then
    ok "pnpm build 通过"
  else
    bad "pnpm build 失败（详见 /tmp/erp-vite.log）"
    tail -20 /tmp/erp-vite.log
  fi
  cd "$ROOT" || return
}

case "$SCOPE" in
  backend)  run_backend ;;
  db)       run_db ;;
  api)      run_api ;;
  frontend) run_frontend ;;
  *)        run_backend; run_db; run_api; run_frontend ;;
esac

head_ "汇总"
printf '  通过 %d 项，失败 %d 项\n' "$PASS" "$FAIL"
if [ "$FAIL" -gt 0 ]; then
  printf '  失败项：\n'
  for i in "${FAILED_ITEMS[@]}"; do printf '    - %s\n' "$i"; done
  exit 1
fi
printf '  \033[32m全部通过\033[0m\n'
exit 0
