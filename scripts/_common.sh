#!/usr/bin/env bash
# ★ ERP 部署工具 —— 公共函数库
#
# 被 scripts/deploy.sh / server-init.sh / backup.sh / restore.sh 引用。
# ★ 本文件不要单独执行。
#
# 依赖：bash、grep、sed、awk、find、sort、tar、gzip、date
#       Docker + Docker Compose v2（只有 deploy/backup/restore 需要）

# ---------------------------------------------------------------- 颜色输出
if [ -t 1 ] && [ -z "${NO_COLOR:-}" ]; then
  C_RED=$'\033[31m'; C_GRN=$'\033[32m'; C_YEL=$'\033[33m'
  C_BLU=$'\033[36m'; C_BLD=$'\033[1m'; C_OFF=$'\033[0m'
else
  C_RED=''; C_GRN=''; C_YEL=''; C_BLU=''; C_BLD=''; C_OFF=''
fi

step() { printf '\n%s▶ %s%s\n' "${C_BLU}${C_BLD}" "$*" "${C_OFF}"; }
ok()   { printf '  %s✓%s %s\n' "${C_GRN}" "${C_OFF}" "$*"; }
info() { printf '  · %s\n' "$*"; }
warn() { printf '  %s!%s %s\n' "${C_YEL}" "${C_OFF}" "$*" >&2; }
err()  { printf '  %s✗%s %s\n' "${C_RED}" "${C_OFF}" "$*" >&2; }
die()  { err "$*"; exit 1; }

# ------------------------------------------------------------ dry-run 支持
DRY_RUN="${DRY_RUN:-false}"
is_dry() { [ "$DRY_RUN" = "true" ]; }

# run <cmd...>    —— 执行命令；dry-run 时只打印不执行
run() {
  if is_dry; then
    printf '  %s[dry-run]%s %s\n' "${C_YEL}" "${C_OFF}" "$*"
    return 0
  fi
  "$@"
}

# run_sh <shell 串> —— 需要管道/重定向时用
run_sh() {
  if is_dry; then
    printf '  %s[dry-run]%s %s\n' "${C_YEL}" "${C_OFF}" "$1"
    return 0
  fi
  eval "$1"
}

# ------------------------------------------------------------ 基础工具函数
require_cmd() {
  local missing=0 c
  for c in "$@"; do
    command -v "$c" >/dev/null 2>&1 || { err "缺少依赖命令：$c"; missing=1; }
  done
  [ "$missing" -eq 0 ] || exit 1
}

# env_get <KEY> [默认值] —— 从 env 文件里取值（不 source，避免执行恶意内容）
env_get() {
  local key="$1" default="${2:-}" val
  if [ -f "${ERP_ENV_FILE:-}" ]; then
    val=$(grep -E "^[[:space:]]*${key}=" "${ERP_ENV_FILE}" 2>/dev/null | tail -n 1 | cut -d= -f2- || true)
    val="${val%$'\r'}"
    val=$(printf '%s' "$val" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' \
                              -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'\$//")
    if [ -n "$val" ]; then printf '%s' "$val"; return 0; fi
  fi
  printf '%s' "$default"
}

# mask_secrets —— 把敏感变量的值替换成 ***
# 命中规则：变量名里含 PASSWORD / SECRET / TOKEN / ACCESS_KEY / PRIVATE_KEY /
#           CREDENTIAL / API_KEY 的键，值一律换成 ***
mask_secrets() {
  sed -E 's/^([[:space:]]*[A-Za-z0-9_]*(PASSWORD|SECRET|TOKEN|ACCESS_KEY|PRIVATE_KEY|CREDENTIAL|API_KEY)[A-Za-z0-9_]*[[:space:]]*=).*$/\1***/' "$1"
}

# human_size <字节数>
human_size() {
  awk -v b="${1:-0}" 'BEGIN{
    split("B KB MB GB TB", u, " ");
    i = 1;
    while (b >= 1024 && i < 5) { b = b / 1024; i++ }
    if (i == 1) printf "%d%s", b, u[i];
    else printf "%.1f%s", b, u[i];
  }'
}

# file_size <文件>
file_size() {
  local bytes
  bytes=$(wc -c < "$1" 2>/dev/null | tr -d ' ')
  human_size "${bytes:-0}"
}

# confirm <提示语> —— 交互式确认（要求输入 yes）；非 TTY 时读 stdin
confirm() {
  local prompt="$1" reply=""
  if [ -t 0 ]; then
    printf '%s ' "$prompt" >&2
    read -r reply || reply=""
  else
    read -r reply || reply=""
  fi
  case "$reply" in
    yes|YES|y|Y|Yes) return 0 ;;
    *) return 1 ;;
  esac
}

# docker_ready —— Docker 守护进程是否可用
docker_ready() {
  command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1
}

# compose_version —— 打印 compose 版本（失败返回空）
compose_version() {
  docker compose version 2>/dev/null | head -n 1 || true
}
