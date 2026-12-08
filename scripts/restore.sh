#!/usr/bin/env bash
#
# ★ ERP 从备份恢复
#
# 用法：
#   bash scripts/restore.sh backups/20260101-120000
#   bash scripts/restore.sh --from backups/20260101-120000
#   bash scripts/restore.sh                      # 不给目录 = 取最近一份备份
#   bash scripts/restore.sh --dry-run           # 只打印将要执行的命令
#
# 常用参数：
#   --from <目录>        要恢复的备份目录（也可直接当位置参数传）
#   --backup-root <目录> 备份根目录（默认 <仓库>/backups），不给备份目录时取这里最新一份
#   --env <文件>         env 文件路径（默认 deploy/.env）
#   --database-only      只恢复数据库
#   --storage-only       只恢复上传附件
#   --config-only        只恢复配置文件
#   --clean-storage      恢复附件前先清空附件目录（★ 破坏性）
#   --apply-env          把备份里的配置合并回 live env（★ 会覆盖 live env，先自动备份）
#   --yes                所有确认一律跳过（★ 破坏性操作会直接执行）
#   --dry-run            只打印将要执行的命令，不真执行
#   -h, --help           显示本帮助
#
# 环境变量：
#   ERP_ENV_FILE         env 文件路径（等价于 --env）
#   ERP_BACKUP_DIR       备份根目录（等价于 --backup-root）
#   ERP_RESTORE_TIMEOUT  等待服务健康的超时秒数，默认 600
#
# 依赖：bash、docker、docker compose v2
# ★ 不需要宿主机装 psql —— 全部走 docker exec。
# ★ 本脚本不打印任何密码；备份里的密码字段是 ***，不会被当成真密码写回去。

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=scripts/_common.sh
. "$ROOT/scripts/_common.sh"

ENV_FILE="${ERP_ENV_FILE:-$ROOT/deploy/.env}"
COMPOSE_FILE="$ROOT/deploy/docker-compose.release.yml"
BACKUP_ROOT="${ERP_BACKUP_DIR:-$ROOT/backups}"
BACKUP_DIR=""
RESTORE_TIMEOUT="${ERP_RESTORE_TIMEOUT:-600}"
DO_DB=true
DO_STORAGE=true
DO_CONFIG=true
CLEAN_STORAGE=false
APPLY_ENV=false
ASSUME_YES=false

usage() {
  sed -n '2,${/^#/!q;s/^# \?//;p;}' "$0"
}

# ------------------------------------------------------------ 参数解析
while [ $# -gt 0 ]; do
  case "$1" in
    --from)
      shift; [ $# -gt 0 ] || die "--from 需要一个备份目录"
      BACKUP_DIR="$1"
      ;;
    --backup-root)
      shift; [ $# -gt 0 ] || die "--backup-root 需要一个目录"
      BACKUP_ROOT="$1"
      ;;
    --env)
      shift; [ $# -gt 0 ] || die "--env 需要一个文件路径"
      ENV_FILE="$1"
      ;;
    --database-only) DO_DB=true;  DO_STORAGE=false; DO_CONFIG=false ;;
    --storage-only)  DO_DB=false; DO_STORAGE=true;  DO_CONFIG=false ;;
    --config-only)   DO_DB=false; DO_STORAGE=false; DO_CONFIG=true ;;
    --clean-storage) CLEAN_STORAGE=true ;;
    --apply-env)     APPLY_ENV=true ;;
    --yes|-y)        ASSUME_YES=true ;;
    --dry-run)       DRY_RUN=true ;;
    -h|--help)       usage; exit 0 ;;
    -*)              err "未知参数：$1"; usage; exit 1 ;;
    *)               BACKUP_DIR="$1" ;;
  esac
  shift
done

export ERP_ENV_FILE="$ENV_FILE"

compose() {
  if is_dry; then
    printf '  %s[dry-run]%s docker compose --env-file %s -f %s %s\n' \
      "${C_YEL}" "${C_OFF}" "$ENV_FILE" "$COMPOSE_FILE" "$*"
    return 0
  fi
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"
}

# 破坏性操作前的确认
need_confirm() {
  local prompt="$1"
  if is_dry; then
    printf '  %s[dry-run]%s 本来要问你：%s\n' "${C_YEL}" "${C_OFF}" "$prompt"
    return 0
  fi
  if [ "$ASSUME_YES" = true ]; then
    info "已用 --yes 跳过确认：${prompt}"
    return 0
  fi
  if confirm "${prompt} 输入 yes 继续："; then
    return 0
  fi
  die "已取消"
}

DB_USER=$(env_get POSTGRES_USER erp)
DB_NAME=$(env_get POSTGRES_DB erp)
STORAGE_PATH="/var/lib/erp/storage"

# 把备份里被脱敏成 *** 的字段，用 live env 里的真值补回去
# 用法：merge_env <脱敏后的备份> <live env> <输出文件>
# 返回 0 = 成功合并；返回 1 = 没合并（调用方自己处理）
merge_env() {
  local sanitized="$1" live="$2" out="$3"
  [ -f "$sanitized" ] || return 1
  if [ ! -f "$live" ]; then
    cp "$sanitized" "$out"
    return 1
  fi
  awk -F= '
    NR==FNR {
      if ($0 ~ /^[A-Za-z_][A-Za-z0-9_]*=/) {
        k=$1; v=substr($0, index($0,"=")+1); live[k]=v
      }
      next
    }
    {
      if ($0 ~ /^[A-Za-z_][A-Za-z0-9_]*=/) {
        k=$1; v=substr($0, index($0,"=")+1)
        if (v == "***" && (k in live)) v = live[k]
        print k "=" v
        next
      }
      print
    }
  ' "$live" "$sanitized" > "$out"
  return 0
}

# ------------------------------------------------------------ 步骤 1：定位备份
step "步骤 1/7 · 定位备份"

if [ -z "$BACKUP_DIR" ]; then
  latest=$(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d 2>/dev/null | sort -r | head -n 1 || true)
  if [ -n "$latest" ]; then
    BACKUP_DIR="$latest"
    info "没指定备份目录，取最近一份：${BACKUP_DIR}"
  else
    BACKUP_DIR="${BACKUP_ROOT}/<时间戳>"
    warn "在 ${BACKUP_ROOT} 下没找到任何备份"
  fi
fi
info "备份目录：${BACKUP_DIR}"

if is_dry; then
  info "[dry-run] 下面会检查 db.dump / storage.tar.gz / env.sanitized 是否齐全"
else
  [ -d "$BACKUP_DIR" ] || die "备份目录不存在：${BACKUP_DIR}"
  if [ -f "${BACKUP_DIR}/manifest.txt" ]; then
    info "备份清单："
    sed 's/^/      | /' "${BACKUP_DIR}/manifest.txt"
  fi
fi

DB_FILE="${BACKUP_DIR}/db.dump"
STORAGE_FILE="${BACKUP_DIR}/storage.tar.gz"
ENV_SANITIZED="${BACKUP_DIR}/env.sanitized"

if is_dry; then
  for f in "$DB_FILE" "$STORAGE_FILE" "$ENV_SANITIZED"; do
    info "[dry-run] 检查文件：${f}"
  done
else
  missing=0
  if [ "$DO_DB" = true ] && [ ! -f "$DB_FILE" ]; then
    err "缺 db.dump —— 数据库没法恢复"
    missing=1
  fi
  if [ "$DO_STORAGE" = true ] && [ ! -f "$STORAGE_FILE" ]; then
    warn "缺 storage.tar.gz —— 附件没法恢复（可以加 --no-storage 之类只恢复一部分）"
  fi
  if [ "$DO_CONFIG" = true ] && [ ! -f "$ENV_SANITIZED" ]; then
    warn "缺 env.sanitized —— 配置没法恢复"
  fi
  [ "$missing" -eq 0 ] || exit 1
  for f in "$DB_FILE" "$STORAGE_FILE" "$ENV_SANITIZED"; do
    [ -f "$f" ] && info "$(basename "$f")  $(file_size "$f")"
  done
fi

# ------------------------------------------------------------ 步骤 2：前置检查
step "步骤 2/7 · 前置检查"

if is_dry; then
  info "[dry-run] 检查 docker 守护进程与 env 文件"
  info "[dry-run] 目标数据库：${DB_USER}@${DB_NAME}"
else
  if ! docker_ready; then
    die "docker 不可用（守护进程没跑？）"
  fi
  ok "docker 可用（$(compose_version)）"

  if [ ! -f "$ENV_FILE" ]; then
    die "找不到 env 文件：${ENV_FILE}（先 cp deploy/.env.release.example deploy/.env）"
  fi
  ok "env 文件存在：${ENV_FILE}"

  provider=$(env_get ERP_STORAGE_PROVIDER local)
  if [ "$DO_STORAGE" = true ] && [ "$provider" != "local" ]; then
    warn "ERP_STORAGE_PROVIDER=${provider} —— 附件不在本地卷里，附件恢复对不上"
  fi
fi

# ------------------------------------------------------------ 步骤 3：确认
step "步骤 3/7 · 确认破坏性操作"
if [ "$DO_DB" = true ]; then
  need_confirm "即将用备份覆盖数据库 ${DB_NAME}（现有数据会被清掉重建），确认？"
fi
if [ "$DO_STORAGE" = true ] && [ "$CLEAN_STORAGE" = true ]; then
  need_confirm "即将清空附件目录 ${STORAGE_PATH} 后再恢复，确认？"
fi
if [ "$DO_CONFIG" = true ] && [ "$APPLY_ENV" = true ]; then
  need_confirm "即将把备份里的配置写回 ${ENV_FILE}（会先自动备份一份），确认？"
fi

# ------------------------------------------------------------ 步骤 4：容器就位
step "步骤 4/7 · 确保容器在跑"
if is_dry; then
  info "[dry-run] docker compose up -d（postgres / redis / server / web）"
else
  compose up -d postgres redis
  compose up -d server web || warn "web 起不来也没关系 —— 附件恢复只要 server 容器在"
  ok "容器已就绪"
fi

# ------------------------------------------------------------ 步骤 5：恢复附件
if [ "$DO_STORAGE" = true ]; then
  step "步骤 5/7 · 恢复上传附件"
  if is_dry; then
    if [ "$CLEAN_STORAGE" = true ]; then
      info "[dry-run] compose exec -T server sh -c 'find ${STORAGE_PATH} -mindepth 1 -delete'"
    fi
    info "[dry-run] compose exec -T server tar -xzf - -C ${STORAGE_PATH} < ${STORAGE_FILE}"
  else
    if [ ! -f "$STORAGE_FILE" ]; then
      warn "没有 ${STORAGE_FILE}，跳过附件恢复"
    else
      if [ "$CLEAN_STORAGE" = true ]; then
        compose exec -T server sh -c "find ${STORAGE_PATH} -mindepth 1 -delete" || true
        ok "附件目录已清空"
      fi
      if compose exec -T server tar -xzf - -C "$STORAGE_PATH" < "$STORAGE_FILE"; then
        ok "附件已恢复"
      else
        err "附件恢复失败"
        exit 1
      fi
    fi
  fi
else
  step "步骤 5/7 · 恢复上传附件（跳过）"
  info "本次不恢复附件"
fi

# ------------------------------------------------------------ 步骤 6：恢复数据库
if [ "$DO_DB" = true ]; then
  step "步骤 6/7 · 恢复数据库"
  if is_dry; then
    info "[dry-run] compose stop server web"
    info "[dry-run] compose exec -T postgres psql -U ${DB_USER} -d postgres -c \"SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'\""
    info "[dry-run] compose exec -T postgres pg_restore -U ${DB_USER} -d ${DB_NAME} --clean --if-exists --no-owner --no-privileges --exit-on-error < ${DB_FILE}"
    info "[dry-run] compose up -d server web"
  else
    info "先停掉应用（恢复期间不让它写库）"
    compose stop server web || true

    # 目标库不存在就建一个
    db_exists=$(compose exec -T postgres psql -U "$DB_USER" -d postgres -tAc \
      "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" 2>/dev/null | tr -d ' \r' || echo "")
    if [ "$db_exists" != "1" ]; then
      info "数据库 ${DB_NAME} 不存在，先建出来"
      compose exec -T postgres psql -U "$DB_USER" -d postgres \
        -c "CREATE DATABASE \"${DB_NAME}\" OWNER \"${DB_USER}\"" || true
    fi

    info "pg_restore 恢复中（覆盖现有表）"
    if compose exec -T postgres pg_restore \
        -U "$DB_USER" -d "$DB_NAME" \
        --clean --if-exists --no-owner --no-privileges --exit-on-error < "$DB_FILE"; then
      ok "数据库已恢复"
    else
      err "pg_restore 失败 —— 数据库可能处于半恢复状态，先看上面的报错"
      compose up -d server web || true
      exit 1
    fi
  fi
else
  step "步骤 6/7 · 恢复数据库（跳过）"
  info "本次不恢复数据库"
fi

# ------------------------------------------------------------ 步骤 7：恢复配置
if [ "$DO_CONFIG" = true ]; then
  step "步骤 7/7 · 恢复配置文件"
  RESTORED_ENV="${ENV_FILE}.restored"
  if is_dry; then
    info "[dry-run] 合并 ${ENV_SANITIZED} → ${RESTORED_ENV}（*** 字段从 live env 里取回真值）"
    [ "$APPLY_ENV" = true ] && info "[dry-run] 再把合并结果写回 ${ENV_FILE}（先备份成 ${ENV_FILE}.bak.<时间戳>）"
  else
    if [ ! -f "$ENV_SANITIZED" ]; then
      warn "没有 ${ENV_SANITIZED}，跳过配置恢复"
    else
      # 备份里的密码是 ***，直接从 live env 里把真值补回去
      if merge_env "$ENV_SANITIZED" "$ENV_FILE" "$RESTORED_ENV"; then
        ok "配置已恢复（脱敏字段已从 live env 取回真值）→ ${RESTORED_ENV}"
      else
        cp "$ENV_SANITIZED" "$RESTORED_ENV"
        ok "配置已恢复（脱敏字段仍是 ***，需要手工补）→ ${RESTORED_ENV}"
      fi
      chmod 600 "$RESTORED_ENV" 2>/dev/null || true

      if [ "$APPLY_ENV" = true ]; then
        TS=$(date +%Y%m%d-%H%M%S)
        cp "$ENV_FILE" "${ENV_FILE}.bak.${TS}"
        ok "原 env 已备份 → ${ENV_FILE}.bak.${TS}"
        cp "$RESTORED_ENV" "$ENV_FILE"
        chmod 600 "$ENV_FILE" 2>/dev/null || true
        ok "配置已写回 ${ENV_FILE}"
      else
        info "没写回 ${ENV_FILE}（想直接覆盖就加 --apply-env）"
      fi
    fi
  fi
else
  step "步骤 7/7 · 恢复配置文件（跳过）"
  info "本次不恢复配置"
fi

# ------------------------------------------------------------ 收尾：启动 + 健康
step "收尾 · 启动服务并等健康"

if is_dry; then
  info "[dry-run] compose up -d server web"
  info "[dry-run] 轮询健康状态（超时 ${RESTORE_TIMEOUT}s）"
  info "[dry-run] compose ps"
else
  compose up -d server web

  waited=0
  all_ok=0
  while [ "$waited" -lt "$RESTORE_TIMEOUT" ]; do
    all_ok=1
    for svc in postgres redis server web; do
      cid=$(compose ps -q "$svc" 2>/dev/null | head -n 1 || true)
      st="missing"
      if [ -n "$cid" ]; then
        st=$(docker inspect --format \
          '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' \
          "$cid" 2>/dev/null || echo unknown)
      fi
      [ "$st" = "healthy" ] || all_ok=0
      printf '\r  · 状态 %s' "$st"
    done
    if [ "$all_ok" = "1" ]; then
      printf '\n'
      break
    fi
    sleep 5
    waited=$((waited + 5))
  done

  if [ "$all_ok" != "1" ]; then
    printf '\n'
    err "等待健康超时（${RESTORE_TIMEOUT}s）"
    info "容器状态："
    compose ps || true
    info "server / web 日志尾部："
    compose logs --tail=50 server web || true
    exit 1
  fi
  ok "全部服务已 healthy"
fi

printf '\n'
printf '%s════════════════════════════════════════%s\n' "${C_GRN}${C_BLD}" "${C_OFF}"
if is_dry; then
  printf '%s  恢复流程预览完成（dry-run —— 什么都没改）%s\n' "${C_YEL}${C_BLD}" "${C_OFF}"
else
  printf '%s  恢复完成%s\n' "${C_GRN}${C_BLD}" "${C_OFF}"
fi
printf '%s════════════════════════════════════════%s\n' "${C_GRN}${C_BLD}" "${C_OFF}"
printf '\n'
printf '  恢复来源：%s\n' "$BACKUP_DIR"
printf '\n'
printf '  后续检查：\n'
printf '    bash scripts/verify.sh api\n'
printf '    docker compose --env-file %s -f %s ps\n' "$ENV_FILE" "$COMPOSE_FILE"
printf '\n'
