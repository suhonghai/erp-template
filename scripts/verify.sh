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
COMPOSE="docker compose --env-file deploy/.env -f deploy/docker-compose.release.yml"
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

  head_ "4. skill 遗留表已清除"
  local leftover
  leftover=$(psql_ "SELECT count(*) FROM information_schema.tables
                    WHERE table_name LIKE 'skill%'
                       OR table_name IN ('label_definition','label_translation','review_task',
                                         'promotion_request','security_audit','user_notification')")
  [ "${leftover:-1}" = "0" ] && ok "无 skill 遗留表" || bad "仍有 $leftover 张 skill 遗留表"
}

# ---------------------------------------------------------------- 接口
run_api() {
  head_ "5. 接口冒烟（${BASE_URL}）"

  local user pass
  user="${ERP_ADMIN_USER:-$(grep -E '^ERP_BOOTSTRAP_ADMIN_USERNAME' "$ROOT/deploy/.env" 2>/dev/null | cut -d= -f2)}"
  pass="${ERP_ADMIN_PASSWORD:-$(grep -E '^ERP_BOOTSTRAP_ADMIN_PASSWORD' "$ROOT/deploy/.env" 2>/dev/null | cut -d= -f2)}"
  if [ -z "$user" ]; then
    skip "找不到管理员账号，跳过接口测试"
    return
  fi

  # ★ 图形验证码在生产是必须开着的 —— 本地冒烟环境要在 deploy/.env 里显式关掉，
  #   否则登录接口直接返回 400（下面那行提示会指出来源）。
  local captcha_env
  captcha_env=$(grep -E '^ERP_AUTH_CAPTCHA_ENABLED' "$ROOT/deploy/.env" 2>/dev/null | cut -d= -f2 | tr -d "[:space:]'\"")
  if [ -n "$captcha_env" ] && [ "$captcha_env" != "false" ]; then
    skip "deploy/.env 的 ERP_AUTH_CAPTCHA_ENABLED=$captcha_env —— 登录可能会被验证码 400 挡掉"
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
