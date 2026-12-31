#!/usr/bin/env bash
#
# ★ ERP 一键部署
#
# 用法：
#   bash scripts/deploy.sh                # 完整流程（自检 → 校验 → 备份 → 拉取预构建镜像 → 启动 → 健康 → 验收）
#   bash scripts/deploy.sh --build        # 不走预构建：在服务器本机从源码构建镜像再启动
#   bash scripts/deploy.sh --check        # 只做环境自检，不改动任何东西
#   bash scripts/deploy.sh --dry-run      # 只打印将要执行的命令，不真执行
#   bash scripts/deploy.sh --skip-build   # 不拉取也不构建，直接用本机已有镜像启动（离线场景）
#   bash scripts/deploy.sh --env FILE     # 指定 env 文件（默认 deploy/.env）
#
# 镜像来源（三选一）：
#   · 默认：docker compose pull 拉取 .env 里 ERP_SERVER_IMAGE / ERP_WEB_IMAGE 的预构建镜像
#     （推送镜像用 bash scripts/build-push-images.sh --push）
#   · --build：服务器本机 docker compose build（需要服务器能访问 Maven/npm 源）
#   · --skip-build：完全不碰镜像，直接用本机现成的镜像启动
#
# 环境变量：
#   ERP_HEALTH_TIMEOUT   等待健康检查的超时秒数，默认 600
#   ERP_ENV_FILE         env 文件路径（等价于 --env）
#
# 依赖：bash、docker、docker compose v2、curl、grep/sed/awk
# ★ 本脚本不打印任何密码。

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=scripts/_common.sh
. "$ROOT/scripts/_common.sh"

ENV_FILE="${ERP_ENV_FILE:-$ROOT/deploy/.env}"
ENV_EXAMPLE="$ROOT/deploy/.env.release.example"
COMPOSE_FILE="$ROOT/deploy/docker-compose.release.yml"
COMPOSE_HTTPS_FILE="$ROOT/deploy/docker-compose.https.yml"
VALIDATE_SCRIPT="$ROOT/deploy/validate-release-config.sh"
VERIFY_SCRIPT="$ROOT/scripts/verify.sh"
BACKUP_SCRIPT="$ROOT/scripts/backup.sh"

CHECK_ONLY=false
# ★ 默认走「预构建镜像」：compose pull；--build 才本机构建；--skip-build = 既不拉也不建
BUILD_LOCAL=false
SKIP_PULL=false
ENV_CREATED=false
USE_HTTPS=false

usage() {
  # ★ 从第 2 行起逐行打印头部注释，遇到第一行非注释就停（别写死行号，理由见 backup.sh）
  sed -n '2,${/^#/!q;s/^# \?//;p;}' "$0"
}

# ------------------------------------------------------------ 参数解析
while [ $# -gt 0 ]; do
  case "$1" in
    --check)      CHECK_ONLY=true ;;
    --build)      BUILD_LOCAL=true ;;
    --skip-build) SKIP_PULL=true ;;
    --https)      USE_HTTPS=true ;;
    --dry-run)    DRY_RUN=true ;;
    --env)
      shift
      [ $# -gt 0 ] || die "--env 需要一个文件路径"
      ENV_FILE="$1"
      ;;
    -h|--help)    usage; exit 0 ;;
    *)            err "未知参数：$1"; usage; exit 1 ;;
  esac
  shift
done

export ERP_ENV_FILE="$ENV_FILE"

# ★ .env 里配了 ERP_SSL_DOMAIN → 自动启用「容器内 nginx 终止 TLS」那条路线
#   （叠加 deploy/docker-compose.https.yml）。
#   走「宿主机 nginx」那条路线（scripts/server-init.sh）的话 .env 里不要填 ERP_SSL_DOMAIN，
#   否则两条路线会同时占宿主的 80/443。
if [ "$USE_HTTPS" = false ] && [ -f "$ENV_FILE" ]; then
  ssl_domain="$(grep -E '^ERP_SSL_DOMAIN=' "$ENV_FILE" | head -1 | cut -d= -f2- || true)"
  case "$ssl_domain" in
    ""|your-domain.com|example.com) ;;
    *) USE_HTTPS=true ;;
  esac
fi
if [ "$USE_HTTPS" = true ]; then
  info "启用 HTTPS 模式（叠加 deploy/docker-compose.https.yml）"
fi

# ------------------------------------------------------------ 工具函数
compose() {
  if is_dry; then
    if [ "$USE_HTTPS" = true ]; then
      printf '  %s[dry-run]%s docker compose --env-file %s -f %s -f %s %s\n' \
        "${C_YEL}" "${C_OFF}" "$ENV_FILE" "$COMPOSE_FILE" "$COMPOSE_HTTPS_FILE" "$*"
    else
      printf '  %s[dry-run]%s docker compose --env-file %s -f %s %s\n' \
        "${C_YEL}" "${C_OFF}" "$ENV_FILE" "$COMPOSE_FILE" "$*"
    fi
    return 0
  fi
  if [ "$USE_HTTPS" = true ]; then
    docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" -f "$COMPOSE_HTTPS_FILE" "$@"
  else
    docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"
  fi
}

# 端口是否被占用（兼容 lsof / ss / netstat）
port_in_use() {
  local port="$1"
  if command -v lsof >/dev/null 2>&1; then
    lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1 && return 0
  elif command -v ss >/dev/null 2>&1; then
    ss -ltn 2>/dev/null | awk '{print $4}' | grep -qE "[:.]${port}\$" && return 0
  elif command -v netstat >/dev/null 2>&1; then
    netstat -an 2>/dev/null | grep -E "[:.]${port}[[:space:]].*LISTEN" >/dev/null && return 0
  fi
  return 1
}

# 某个 compose 服务的健康状态
service_state() {
  local svc="$1" cid
  cid=$(compose ps -a -q "$svc" 2>/dev/null | head -n 1 || true)
  if [ -z "$cid" ]; then printf 'missing'; return 0; fi
  if is_dry; then printf 'dry-run'; return 0; fi
  docker inspect --format \
    '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' \
    "$cid" 2>/dev/null || printf 'unknown'
}

# ------------------------------------------------------------ 步骤 1：环境自检
DO_CHECK=1

check_docker() {
  step "步骤 1/6 · 环境自检"
  local problems=0

  if ! command -v docker >/dev/null 2>&1; then
    err "没装 docker。请先在服务器上跑：sudo bash scripts/server-init.sh"
    problems=$((problems + 1))
  elif ! docker info >/dev/null 2>&1; then
    err "docker 命令存在但守护进程没跑。试试：sudo systemctl start docker"
    problems=$((problems + 1))
  else
    ok "docker 守护进程正常（$(docker version --format '{{.Server.Version}}' 2>/dev/null || echo '版本未知')）"
  fi

  if ! docker compose version >/dev/null 2>&1; then
    err "没装 docker compose 插件（v2）。请先跑：sudo bash scripts/server-init.sh"
    problems=$((problems + 1))
  else
    ok "docker compose 可用（$(compose_version)）"
  fi

  # 端口检查
  local api_port web_port pg_port redis_port
  api_port=$(env_get API_PORT 8093)
  web_port=$(env_get WEB_PORT 8092)
  pg_port=$(env_get POSTGRES_PORT 5432)
  redis_port=$(env_get REDIS_PORT 6379)

  local svc_running
  for pair in "$web_port:web" "$api_port:server" "$pg_port:postgres" "$redis_port:redis"; do
    local p svc
    p="${pair%%:*}"; svc="${pair##*:}"
    if ! port_in_use "$p"; then
      ok "端口 ${p}（${svc}）空闲"
      continue
    fi
    # 端口被占：如果是我们自己的容器，就没事
    svc_running=$(compose ps -q "$svc" 2>/dev/null | head -n 1 || true)
    if [ -n "$svc_running" ]; then
      warn "端口 ${p} 已被本项目自己的 ${svc} 容器占用（正常，会原地重建）"
    else
      err "端口 ${p} 已被其他程序占用（${svc}），请先释放或改 env 里的端口"
      problems=$((problems + 1))
    fi
  done

  # env 文件
  if [ ! -f "$ENV_FILE" ]; then
    if [ "$CHECK_ONLY" = true ]; then
      err "env 文件不存在：${ENV_FILE}"
      problems=$((problems + 1))
    else
      info "env 文件不存在，从模板创建：$(basename "$ENV_EXAMPLE") → ${ENV_FILE}"
      run cp "$ENV_EXAMPLE" "$ENV_FILE"
      [ -f "$ENV_FILE" ] && ENV_CREATED=true
    fi
  else
    ok "env 文件存在：${ENV_FILE}"
  fi

  # 必需变量
  if [ -f "$ENV_FILE" ]; then
    local missing=0 k v
    for k in ERP_PUBLIC_BASE_URL POSTGRES_DB POSTGRES_USER POSTGRES_PASSWORD ERP_STORAGE_PROVIDER; do
      v=$(env_get "$k")
      if [ -z "$v" ]; then
        err "env 里 ${k} 为空"
        missing=$((missing + 1))
      fi
    done
    if [ "$(env_get ERP_BOOTSTRAP_ADMIN_ENABLED false)" = "true" ]; then
      v=$(env_get ERP_BOOTSTRAP_ADMIN_PASSWORD)
      if [ -z "$v" ]; then
        err "env 里 ERP_BOOTSTRAP_ADMIN_PASSWORD 为空（ERP_BOOTSTRAP_ADMIN_ENABLED=true 时必填）"
        missing=$((missing + 1))
      fi
    fi
    if [ "$missing" -eq 0 ]; then
      ok "必需变量都已填写"
    else
      problems=$((problems + missing))
    fi
  fi

  if [ "$problems" -gt 0 ]; then
    printf '\n'
    err "环境自检发现 ${problems} 个问题"
    return 1
  fi
  ok "环境自检通过"
  return 0
}

# ------------------------------------------------------------ 步骤 2：校验 env
check_env() {
  step "步骤 2/6 · 校验 env 配置"
  if [ ! -f "$VALIDATE_SCRIPT" ]; then
    err "找不到校验脚本：${VALIDATE_SCRIPT}"
    return 1
  fi
  if is_dry; then
    info "[dry-run] sh ${VALIDATE_SCRIPT} ${ENV_FILE}"
    return 0
  fi
  if sh "$VALIDATE_SCRIPT" "$ENV_FILE"; then
    ok "env 校验通过"
    return 0
  fi
  printf '\n'
  err "env 校验没通过 —— 上面列出的 ERROR 必须全部改掉"
  if [ "$ENV_CREATED" = true ]; then
    info "这份 env 是刚从模板生成的，至少要改这 4 项："
    info "  ERP_PUBLIC_BASE_URL          改成你的域名（https:// 开头，不带尾部斜杠）"
    info "  POSTGRES_PASSWORD             一个强密码"
    info "  ERP_BOOTSTRAP_ADMIN_PASSWORD  一个强密码（首次登录后马上改掉）"
    info "  SESSION_COOKIE_SECURE         配了 HTTPS 就填 true"
  fi
  return 1
}

# ------------------------------------------------------------ 步骤 3：部署前备份
do_backup() {
  step "步骤 3/6 · 部署前自动备份"
  if [ ! -f "$BACKUP_SCRIPT" ]; then
    warn "找不到备份脚本 ${BACKUP_SCRIPT}，跳过"
    return 0
  fi
  if is_dry; then
    info "[dry-run] bash ${BACKUP_SCRIPT}"
    return 0
  fi
  # 数据库里还没有数据（新装）就不用备份
  if ! bash "$BACKUP_SCRIPT" --only-if-data; then
    warn "部署前备份没成功 —— 继续部署（数据本身可能还是空的）"
  fi
  return 0
}

# ------------------------------------------------------------ 步骤 4：构建并启动
build_and_up() {
  step "步骤 4/6 · 准备镜像并启动服务"
  if [ "$BUILD_LOCAL" = true ]; then
    info "--build：服务器本机从源码构建 server / web 镜像（首次会比较久）"
    compose build
  elif [ "$SKIP_PULL" = true ]; then
    info "--skip-build：不拉取也不构建，直接用本机已有镜像启动"
  else
    info "拉取预构建镜像（ERP_SERVER_IMAGE / ERP_WEB_IMAGE / ERP_VERSION 见 env）"
    if ! compose pull; then
      err "预构建镜像拉取失败：请检查 .env 里的 ERP_SERVER_IMAGE / ERP_WEB_IMAGE / ERP_VERSION"
      err "是否指向可访问的镜像仓库（私有仓库需先 docker login）；或改用 --build 在本机从源码构建"
      return 1
    fi
  fi
  compose up -d
  ok "服务已启动"
}

# ------------------------------------------------------------ 步骤 5：等待健康
wait_healthy() {
  local timeout="${ERP_HEALTH_TIMEOUT:-600}"
  local waited=0
  step "步骤 5/6 · 等待服务健康（超时 ${timeout}s）"

  if is_dry; then
    info "[dry-run] 轮询 docker compose ps 直到 server/web healthy"
    return 0
  fi

  local svcs="postgres redis server web" svc st all_ok
  while [ "$waited" -lt "$timeout" ]; do
    all_ok=1
    for svc in $svcs; do
      st=$(service_state "$svc")
      if [ "$st" != "healthy" ]; then all_ok=0; fi
      printf '\r  · 状态 %s%s' \
        "$(for s in $svcs; do printf '%s=%s ' "$s" "$(service_state "$s")"; done)" "${C_OFF}"
    done
    if [ "$all_ok" = "1" ]; then
      printf '\n'
      ok "全部服务已 healthy"
      return 0
    fi
    sleep 5
    waited=$((waited + 5))
  done

  printf '\n'
  err "等待健康超时（${timeout}s），服务没能全部 healthy"
  info "最后的容器状态："
  compose ps || true
  info "server / web 日志尾部："
  compose logs --tail=50 server web || true
  return 1
}

# ------------------------------------------------------------ 步骤 6：接口验收
verify_api() {
  step "步骤 6/6 · 接口冒烟验收"
  if [ ! -f "$VERIFY_SCRIPT" ]; then
    warn "找不到验收脚本 ${VERIFY_SCRIPT}，跳过"
    return 0
  fi
  if is_dry; then
    info "[dry-run] bash ${VERIFY_SCRIPT} api"
    return 0
  fi
  local api_port base
  api_port=$(env_get API_PORT 8093)
  base="http://127.0.0.1:${api_port}"
  info "验收目标：${base}"
  if ERP_BASE_URL="$base" bash "$VERIFY_SCRIPT" api; then
    ok "接口冒烟全部通过"
    return 0
  fi
  err "接口冒烟有失败项（详见上面）"
  return 1
}

# ------------------------------------------------------------ 收尾输出
print_summary() {
  local base url admin
  base=$(env_get ERP_PUBLIC_BASE_URL "")
  admin=$(env_get ERP_BOOTSTRAP_ADMIN_USERNAME "admin")

  printf '\n'
  printf '%s════════════════════════════════════════%s\n' "${C_GRN}${C_BLD}" "${C_OFF}"
  printf '%s  部署完成%s\n' "${C_GRN}${C_BLD}" "${C_OFF}"
  printf '%s════════════════════════════════════════%s\n' "${C_GRN}${C_BLD}" "${C_OFF}"
  printf '\n  访问地址：%s\n' "${base:-（env 里没配 ERP_PUBLIC_BASE_URL，本机访问 http://<服务器IP>:$(env_get WEB_PORT 8092)）}"
  printf '  登录账号：%s\n' "$admin"
  printf '  登录密码：见 %s 里的 ERP_BOOTSTRAP_ADMIN_PASSWORD（脚本不打印密码）\n' "$ENV_FILE"
  printf '              ★ 首次登录后请立刻在「个人中心 → 修改密码」里改掉\n'
  printf '\n  后续常用命令（在本仓库根目录执行）：\n'
  printf '    # 看状态\n'
  printf '    docker compose --env-file %s -f %s ps\n' "$ENV_FILE" "$COMPOSE_FILE"
  printf '    # 看日志（server）\n'
  printf '    docker compose --env-file %s -f %s logs -f server\n' "$ENV_FILE" "$COMPOSE_FILE"
  printf '    # 重启\n'
  printf '    docker compose --env-file %s -f %s restart server\n' "$ENV_FILE" "$COMPOSE_FILE"
  printf '    # 备份 / 恢复\n'
  printf '    bash scripts/backup.sh --keep 7\n'
  printf '    bash scripts/restore.sh backups/<时间戳>\n'
  printf '\n'
}

# ============================================================ 主流程
main() {
  printf '%s\n' "${C_BLD}ERP 一键部署${C_OFF}（$(date '+%Y-%m-%d %H:%M:%S')）"

  if ! check_docker; then
    if [ "$CHECK_ONLY" = true ]; then
      exit 1
    fi
    exit 1
  fi

  if [ "$CHECK_ONLY" = true ]; then
    printf '\n'
    ok "--check 模式：只做了自检，没有改动任何东西"
    exit 0
  fi

  if is_dry; then
    printf '\n  %s[dry-run]%s 下面只会打印命令，不会真的执行\n' "${C_YEL}" "${C_OFF}"
  fi

  check_env  || exit 1
  do_backup
  build_and_up
  wait_healthy || exit 1
  verify_api  || exit 1
  print_summary
}

main "$@"
