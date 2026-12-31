#!/usr/bin/env bash
#
# ★ ERP 数据备份
#
# 备份三样东西：
#   1. PostgreSQL 数据库（pg_dump 自定义格式，可用 pg_restore 恢复）
#   2. 上传附件目录（容器内 /var/lib/erp/storage）
#   3. 配置文件 deploy/.env（★ 密码类字段脱敏成 ***）
#
# 用法：
#   bash scripts/backup.sh                     # 备份到 backups/<时间戳>/
#   bash scripts/backup.sh --keep 7            # 只保留最近 7 份，旧的自动清理
#   bash scripts/backup.sh --output /var/backups/erp   # 换备份根目录
#   bash scripts/backup.sh --dry-run           # 只打印将要执行的命令
#   bash scripts/backup.sh --only-if-data      # 数据库里没数据就跳过（deploy.sh 用）
#   bash scripts/backup.sh --no-storage        # 只备份数据库 + 配置
#
# 环境变量：
#   ERP_BACKUP_DIR   备份根目录（默认 <仓库>/backups）
#
# 依赖：bash、docker、docker compose v2
# ★ 不需要宿主机装 psql —— 全部走 docker exec。
# ★ 本脚本不打印任何密码。

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=scripts/_common.sh
. "$ROOT/scripts/_common.sh"

ENV_FILE="${ERP_ENV_FILE:-$ROOT/deploy/.env}"
COMPOSE_FILE="$ROOT/deploy/docker-compose.release.yml"
BACKUP_DIR="${ERP_BACKUP_DIR:-$ROOT/backups}"
KEEP=""
SKIP_STORAGE=false
ONLY_IF_DATA=false
FORCE=false

# ★ 从第 2 行起逐行打印头部注释，**遇到第一行非注释就停** ——
#   不要写死行号（sed -n '2,25p'）：头部注释一改就跟着越界，
#   把 `set -euo pipefail` 这类代码行也打到 --help 里（实测踩过）。
usage() { sed -n '2,${/^#/!q;s/^# \?//;p;}' "$0"; }

while [ $# -gt 0 ]; do
  case "$1" in
    --keep)
      shift
      [ $# -gt 0 ] || die "--keep 需要一个数字"
      KEEP="$1"
      ;;
    --output)
      shift
      [ $# -gt 0 ] || die "--output 需要一个目录"
      BACKUP_DIR="$1"
      ;;
    --no-storage)  SKIP_STORAGE=true ;;
    --only-if-data) ONLY_IF_DATA=true ;;
    --force)       FORCE=true ;;
    --dry-run)     DRY_RUN=true ;;
    -h|--help)     usage; exit 0 ;;
    *)             err "未知参数：$1"; usage; exit 1 ;;
  esac
  shift
done

export ERP_ENV_FILE="$ENV_FILE"

# KEEP 为空 = 不清理旧备份（默认行为）；给了值才校验
if [ -n "$KEEP" ]; then
  case "$KEEP" in
    *[!0-9]*) die "--keep 只接受正整数，收到：${KEEP}" ;;
  esac
  [ "$KEEP" -lt 1 ] && die "--keep 至少是 1"
fi

compose() {
  if is_dry; then
    printf '  %s[dry-run]%s docker compose --env-file %s -f %s %s\n' \
      "${C_YEL}" "${C_OFF}" "$ENV_FILE" "$COMPOSE_FILE" "$*"
    return 0
  fi
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"
}

DB_USER=$(env_get POSTGRES_USER erp)
DB_NAME=$(env_get POSTGRES_DB erp)
STORAGE_PATH="/var/lib/erp/storage"

# ------------------------------------------------------------ 基础检查
step "准备"

if ! docker_ready; then
  die "docker 不可用（守护进程没跑？）"
fi
ok "docker 可用"

if [ ! -f "$ENV_FILE" ]; then
  die "找不到 env 文件：${ENV_FILE}（先 cp deploy/.env.release.example deploy/.env）"
fi

PG_CID=$(compose ps -q postgres 2>/dev/null | head -n 1 || true)
if [ -z "$PG_CID" ]; then
  if [ "$FORCE" = true ]; then
    warn "postgres 容器没跑，尝试拉起"
    compose up -d postgres
    sleep 5
    PG_CID=$(compose ps -q postgres 2>/dev/null | head -n 1 || true)
  fi
fi
if [ -z "$PG_CID" ]; then
  die "postgres 容器没在跑。跑一次 docker compose up -d postgres，或用 --force 让本脚本拉起"
fi
ok "postgres 容器就绪（${DB_USER}@${DB_NAME}）"

# ------------------------------------------------------------ 数据库有没有数据
has_data=false
if [ "$ONLY_IF_DATA" = true ]; then
  row_count=$(compose exec -T postgres psql -U "$DB_USER" -d "$DB_NAME" -tAc \
    "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'" 2>/dev/null | tr -d ' \r' || echo "")
  if [ -z "$row_count" ] || [ "$row_count" = "0" ]; then
    info "数据库里还没有表，跳过备份"
    exit 0
  fi
  has_data=true
fi

# ------------------------------------------------------------ 准备目录
TS=$(date +%Y%m%d-%H%M%S)
DEST="${BACKUP_DIR}/${TS}"

if is_dry; then
  info "[dry-run] 备份目录：${DEST}"
else
  mkdir -p "$DEST"
  ok "备份目录：${DEST}"
fi

# ------------------------------------------------------------ 1. 数据库
step "1/3 · 备份 PostgreSQL 数据库"
DB_FILE="${DEST}/db.dump"
if is_dry; then
  info "[dry-run] compose exec -T postgres pg_dump -U ${DB_USER} -d ${DB_NAME} -Fc > ${DB_FILE}"
else
  # -Fc = 自定义格式（自带压缩），配合 pg_restore 恢复
  if ! compose exec -T postgres pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc > "$DB_FILE"; then
    err "pg_dump 失败"
    rm -f "$DB_FILE"
    exit 1
  fi
  if [ ! -s "$DB_FILE" ]; then
    err "pg_dump 出来是空文件"
    exit 1
  fi
  ok "数据库已备份（$(file_size "$DB_FILE")）"
fi

# ------------------------------------------------------------ 2. 附件目录
step "2/3 · 备份上传附件目录"
STORAGE_FILE="${DEST}/storage.tar.gz"
if [ "$SKIP_STORAGE" = true ]; then
  info "--no-storage：跳过附件备份"
elif is_dry; then
  info "[dry-run] compose exec -T server tar -czf - -C ${STORAGE_PATH} . > ${STORAGE_FILE}"
else
  SRV_CID=$(compose ps -q server 2>/dev/null | head -n 1 || true)
  if [ -z "$SRV_CID" ]; then
    warn "server 容器没跑，附件目录没法直接导出 —— 跳过附件备份"
  else
    if compose exec -T server tar -czf - -C "$STORAGE_PATH" . > "$STORAGE_FILE" 2>/dev/null; then
      ok "附件已备份（$(file_size "$STORAGE_FILE")）"
    else
      warn "附件备份失败（容器里可能没有 tar），跳过"
      rm -f "$STORAGE_FILE"
    fi
  fi
fi

# ------------------------------------------------------------ 3. 配置（脱敏）
step "3/3 · 备份配置文件（密码已脱敏）"
ENV_FILE_OUT="${DEST}/env.sanitized"
if is_dry; then
  info "[dry-run] 脱敏 ${ENV_FILE} → ${ENV_FILE_OUT}"
else
  if [ -f "$ENV_FILE" ]; then
    mask_secrets "$ENV_FILE" > "$ENV_FILE_OUT"
    chmod 600 "$ENV_FILE_OUT"
    ok "配置已备份（敏感值替换成 ***）"
  else
    warn "env 文件不存在，跳过"
  fi
fi

# ------------------------------------------------------------ 清单
MANIFEST="${DEST}/manifest.txt"
if ! is_dry; then
  {
    echo "# ERP 备份清单"
    echo "时间: $(date '+%Y-%m-%d %H:%M:%S %Z')"
    echo "主机: $(hostname 2>/dev/null || echo unknown)"
    echo "数据库: ${DB_USER}@${DB_NAME}"
    echo "数据库镜像: $(compose exec -T postgres postgres --version 2>/dev/null | head -n 1 || echo unknown)"
    echo "ERP 版本: $(env_get ERP_VERSION latest)"
    echo "附件目录: ${STORAGE_PATH}"
    echo ""
    echo "## 恢复命令"
    echo "bash scripts/restore.sh ${DEST}"
    echo ""
    echo "## 文件清单"
  } > "$MANIFEST"
  for f in "$DEST"/db.dump "$DEST"/storage.tar.gz "$DEST"/env.sanitized; do
    [ -f "$f" ] || continue
    printf '%-16s %s\n' "$(basename "$f")" "$(file_size "$f")" >> "$MANIFEST"
  done
fi

# ------------------------------------------------------------ 清理旧备份
if [ -n "$KEEP" ]; then
  step "清理旧备份（只保留最近 ${KEEP} 份）"
  if is_dry; then
    info "[dry-run] 列出 ${BACKUP_DIR} 下多余的备份目录并删除"
  else
    mkdir -p "$BACKUP_DIR"
    old_list=$(find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d 2>/dev/null | sort -r | tail -n "+$((KEEP + 1))" || true)
    if [ -z "$old_list" ]; then
      ok "没有需要清理的旧备份"
    else
      while IFS= read -r d; do
        [ -n "$d" ] || continue
        rm -rf "$d"
        info "已删除旧备份：${d}"
      done <<< "$old_list"
      ok "清理完成，保留最近 ${KEEP} 份"
    fi
  fi
fi

# ------------------------------------------------------------ 汇总
if ! is_dry; then
  printf '\n'
  ok "备份完成 → ${DEST}"
  printf '\n'
  printf '  %-16s %10s\n' "文件" "大小"
  for f in "$DEST"/db.dump "$DEST"/storage.tar.gz "$DEST"/env.sanitized "$DEST"/manifest.txt; do
    [ -f "$f" ] || continue
    printf '  %-16s %10s\n' "$(basename "$f")" "$(file_size "$f")"
  done
  printf '\n'
  info "恢复：bash scripts/restore.sh ${DEST}"
  printf '\n'
fi
