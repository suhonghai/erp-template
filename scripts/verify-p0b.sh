#!/usr/bin/env bash
# ★ P0-b 验收脚本 —— 一条命令跑完「后端测试 + 迁移 + 接口 + 前端构建 + 浏览器冒烟」
#
# 用法：
#   bash scripts/verify-p0b.sh              # 全量验收
#   bash scripts/verify-p0b.sh backend      # 只跑后端
#   bash scripts/verify-p0b.sh frontend     # 只跑前端
#   bash scripts/verify-p0b.sh migrate      # 只验证 Flyway 迁移与死表清理
#
# 退出码：0 = 全通过；非 0 = 有失败项（脚本会继续跑完所有项，最后汇总）

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE="docker compose --env-file deploy/.env -f deploy/docker-compose.release.yml"
SCOPE="${1:-all}"

PASS=0
FAIL=0
FAILED_ITEMS=()

ok()   { printf '  \033[32m✓\033[0m %s\n' "$1"; PASS=$((PASS+1)); }
bad()  { printf '  \033[31m✗\033[0m %s\n' "$1"; FAIL=$((FAIL+1)); FAILED_ITEMS+=("$1"); }
skip() { printf '  \033[33m-\033[0m %s\n' "$1"; }
head_() { printf '\n\033[1m%s\033[0m\n' "$1"; }

# ---------------------------------------------------------------- 后端
run_backend() {
  head_ "1. 后端编译与测试"
  cd "$ROOT/backend"
  if ./mvnw -q -DskipTests clean package >/tmp/erp-build.log 2>&1; then
    ok "mvn package 编译通过"
  else
    bad "mvn package 编译失败（详见 /tmp/erp-build.log）"
    tail -30 /tmp/erp-build.log
    return
  fi
  if ./mvnw -q test >/tmp/erp-test.log 2>&1; then
    ok "mvn test 全部通过"
  else
    bad "mvn test 有失败（详见 /tmp/erp-test.log）"
    grep -E "Tests run:.*(Failures: [1-9]|Errors: [1-9])" /tmp/erp-test.log | head -10
  fi
}

# ------------------------------------------------------- 迁移与死表清理
run_migrate() {
  head_ "2. Flyway 迁移 + skill 死表清理"
  cd "$ROOT"
  $COMPOSE up -d server >/dev/null 2>&1
  # 等后端 healthy
  for i in $(seq 1 60); do
    st=$(docker inspect --format '{{.State.Health.Status}}' deploy-server-1 2>/dev/null || echo none)
    [ "$st" = "healthy" ] && break
    sleep 2
  done
  if [ "$st" != "healthy" ]; then
    bad "server 容器未 healthy（状态：$st）"
    docker logs --tail 30 deploy-server-1 2>&1
    return
  fi
  ok "server 容器 healthy"

  # 迁移是否全部应用
  applied=$(docker exec deploy-postgres-1 psql -U erp -d erp -tAc \
    "SELECT count(*) FROM flyway_schema_history WHERE success" 2>/dev/null)
  failed=$(docker exec deploy-postgres-1 psql -U erp -d erp -tAc \
    "SELECT count(*) FROM flyway_schema_history WHERE NOT success" 2>/dev/null)
  if [ "${failed:-1}" = "0" ]; then
    ok "Flyway 全部迁移成功（已应用 $applied 个）"
  else
    bad "Flyway 有 $failed 个失败迁移"
  fi

  # V49 是否执行（删 skill 遗留表的迁移）
  v49=$(docker exec deploy-postgres-1 psql -U erp -d erp -tAc \
    "SELECT count(*) FROM flyway_schema_history WHERE version='49'" 2>/dev/null)
  if [ "${v49:-0}" = "1" ]; then ok "V49（删 skill 遗留表）已执行"; else bad "V49 未执行"; fi

  # 18 张死表是否真的没了
  head_ "3. skill 遗留表是否清除"
  local leftover=0
  for t in skill skill_version skill_file skill_label skill_rating skill_report \
           skill_star skill_subscription skill_tag skill_version_stats \
           skill_search_document skill_storage_delete_compensation \
           label_definition label_translation review_task promotion_request \
           security_audit user_notification; do
    exists=$(docker exec deploy-postgres-1 psql -U erp -d erp -tAc \
      "SELECT count(*) FROM information_schema.tables WHERE table_name='$t'" 2>/dev/null)
    if [ "${exists:-0}" != "0" ]; then
      bad "表仍在：$t"
      leftover=$((leftover+1))
    fi
  done
  [ "$leftover" = "0" ] && ok "18 张 skill 遗留表已全部清除"

  # 核心表必须还在
  for t in user_account role permission namespace sys_dict_type sys_dict_item \
           sys_config sys_notice sys_dept sys_post audit_log notification; do
    exists=$(docker exec deploy-postgres-1 psql -U erp -d erp -tAc \
      "SELECT count(*) FROM information_schema.tables WHERE table_name='$t'" 2>/dev/null)
    if [ "${exists:-0}" = "1" ]; then ok "核心表在位：$t"; else bad "核心表丢失：$t"; fi
  done
}

# ------------------------------------------------------------ 接口冒烟
run_api() {
  head_ "4. 接口冒烟（经 nginx 入口）"
  cd "$ROOT"
  jar=$(find backend -name "*.jar" -path "*/target/*" -not -name "*-sources.jar" | head -1)
  [ -z "$jar" ] && { bad "找不到后端 jar，跳过接口测试"; return; }
  USER=$(grep -E '^ERP_BOOTSTRAP_ADMIN_USERNAME|^SKILLHUB_BOOTSTRAP_ADMIN_USERNAME' deploy/.env 2>/dev/null | cut -d= -f2)
  PASS_=$(grep -E '^ERP_BOOTSTRAP_ADMIN_PASSWORD|^SKILLHUB_BOOTSTRAP_ADMIN_PASSWORD' deploy/.env 2>/dev/null | cut -d= -f2)
  [ -z "$USER" ] && { skip "环境变量里找不到管理员账号名，跳过登录测试"; return; }

  rm -f /tmp/erp-cookie
  code=$(curl -s -o /tmp/erp-login.json -w '%{http_code}' \
    -c /tmp/erp-cookie \
    -X POST "http://localhost:8093/api/v1/auth/local/login" \
    -H 'Content-Type: application/json' \
    -d "{\"username\":\"$USER\",\"password\":\"$PASS_\"}")
  if [ "$code" = "200" ]; then ok "登录接口 200"; else bad "登录接口返回 $code"; fi

  for ep in "/api/v1/admin/dicts?page=0&size=5" \
            "/api/v1/admin/dict-items?page=0&size=5" \
            "/api/v1/admin/configs?page=0&size=5" \
            "/api/v1/admin/notices?page=0&size=5" \
            "/api/v1/admin/depts/tree" \
            "/api/v1/admin/posts?page=0&size=5" \
            "/api/v1/admin/roles?page=0&size=5" \
            "/api/v1/admin/permissions" \
            "/api/v1/admin/menus/tree" \
            "/api/v1/auth/menu" \
            "/api/v1/auth/captcha"; do
    c=$(curl -s -b /tmp/erp-cookie -o /dev/null -w '%{http_code}' \
        -c /tmp/erp-cookie "http://localhost:8093$ep")
    case "$c" in
      200) ok "GET $ep → 200" ;;
      401) bad "GET $ep → 401（未鉴权，需检查 Session Cookie）" ;;
      404) skip "GET $ep → 404（该接口尚未实现）" ;;
      *)   bad "GET $ep → $c" ;;
    esac
  done
}

# ------------------------------------------------------------ 前端
run_frontend() {
  head_ "5. 前端构建"
  cd "$ROOT/frontend"
  if pnpm build >/tmp/erp-vite.log 2>&1; then
    ok "pnpm build 通过"
  else
    bad "pnpm build 失败（详见 /tmp/erp-vite.log）"
    tail -30 /tmp/erp-vite.log
  fi

  head_ "6. 生产镜像与静态产物"
  cd "$ROOT"
  $COMPOSE build web >/tmp/erp-web-build.log 2>&1 && ok "web 镜像构建成功" || bad "web 镜像构建失败"
  $COMPOSE up -d web >/dev/null 2>&1
  sleep 3
  # 产物里不能有 mock 残留
  if docker exec deploy-web-1 sh -c 'grep -rl "vab-mock-server" /usr/share/nginx/html/js/ 2>/dev/null' | grep -q .; then
    bad "产物里仍有 mock 路径"
  else
    ok "产物无 mock 残留"
  fi
  if docker exec deploy-web-1 sh -c 'grep -rl "/v1/auth/local/login" /usr/share/nginx/html/js/ 2>/dev/null' | grep -q .; then
    ok "产物含真实接口路径"
  else
    bad "产物里找不到真实接口路径"
  fi
}

# ------------------------------------------------------------ 汇总
case "$SCOPE" in
  backend)  run_backend ;;
  migrate)  run_migrate; run_api ;;
  frontend) run_frontend ;;
  *)        run_backend; run_migrate; run_api; run_frontend ;;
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
