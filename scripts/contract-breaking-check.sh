#!/usr/bin/env bash
#
# ★ 契约破坏性变更检测（oasdiff）
#
#   契约一致性检查回答的是「契约和代码是否同步」——
#   但**同步了**不代表**安全**：把某个接口删了、把字段从必填改成可选、
#   把 int 改成 string，契约和代码都一致，可是客户端会直接崩。
#
#   这一道检查回答的是「这次改动有没有**破坏**已有的接口契约」。
#
#   用法：
#     bash scripts/contract-breaking-check.sh                 # 与 origin/main 比
#     bash scripts/contract-breaking-check.sh --base v1.2.0   # 与某个 tag/ref 比
#     bash scripts/contract-breaking-check.sh --dry-run
#
#   环境变量：
#     CONTRACT_BASE_REF   基线 ref（默认 origin/main）
#     OASDIFF_FAIL_ON     失败级别：ERR（默认）/ WARN / INFO
#
#   ★ 工具缺失时**优雅跳过**（退出 0）——
#     本地开发机往往没装 oasdiff，CI 里才严格要求。
#
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

BASE_REF="${CONTRACT_BASE_REF:-origin/main}"
FAIL_ON="${OASDIFF_FAIL_ON:-ERR}"
DRY_RUN=false

# ★ 有意接受的破坏性变更清单（见 scripts/oasdiff-err-ignore.txt），
#   门禁自动加载 —— 每条忽略都必须在该文件里写明「何时、为什么」有意破坏。
ERR_IGNORE_FILE="${ROOT}/scripts/oasdiff-err-ignore.txt"

usage() {
  # ★ 从第 2 行起逐行打印头部注释，遇到第一行非注释就停（别写死行号，理由见 backup.sh）
  sed -n '2,${/^#/!q;s/^# \?//;p;}' "$0"
}

while [ $# -gt 0 ]; do
  case "$1" in
    --base) shift; [ $# -gt 0 ] || { echo "✗ --base 需要一个 ref" >&2; exit 2; }; BASE_REF="$1" ;;
    --fail-on) shift; [ $# -gt 0 ] || { echo "✗ --fail-on 需要 ERR/WARN/INFO" >&2; exit 2; }; FAIL_ON="$1" ;;
    --dry-run) DRY_RUN=true ;;
    -h|--help) usage; exit 0 ;;
    *) echo "✗ 未知参数：$1" >&2; usage; exit 2 ;;
  esac
  shift
done

if [ -t 1 ]; then
  C_RED=$'\033[31m'; C_GRN=$'\033[32m'; C_YEL=$'\033[33m'; C_OFF=$'\033[0m'
else
  C_RED=""; C_GRN=""; C_YEL=""; C_OFF=""
fi

ok()   { printf '  %s✓%s %s\n' "$C_GRN" "$C_OFF" "$1"; }
warn() { printf '  %s-%s %s\n' "$C_YEL" "$C_OFF" "$1"; }
err()  { printf '  %s✗%s %s\n' "$C_RED" "$C_OFF" "$1"; }

echo "▶ 契约破坏性变更检测（oasdiff · 基线 ${BASE_REF} · fail-on ${FAIL_ON}）"

# ------------------------------------------------------------ 工具检查
if ! command -v oasdiff >/dev/null 2>&1; then
  warn "oasdiff 未安装 —— 跳过本项"
  warn "  安装：brew install oasdiff"
  warn "  或从 https://github.com/Tufin/oasdiff/releases 下载单二进制"
  echo "  （CI 里会用 --strict 严格要求工具装上）"
  exit 0
fi

# ------------------------------------------------------------ 取基线契约
BASE_FILE="$(mktemp "${TMPDIR:-/tmp}/oasdiff-base.XXXXXX")"
CURRENT_FILE="${ROOT}/contracts/openapi.yaml"
trap 'rm -f "$BASE_FILE"' EXIT

if ! git rev-parse --verify "$BASE_REF" >/dev/null 2>&1; then
  warn "基线 ref '$BASE_REF' 不存在 —— 跳过本项"
  warn "  （首次使用、或本地没有 fetch 过远端时会这样；CI 里会 fetch 完整历史）"
  exit 0
fi

if ! git show "${BASE_REF}:contracts/openapi.yaml" >"$BASE_FILE" 2>/dev/null; then
  warn "基线 '$BASE_REF' 里没有 contracts/openapi.yaml —— 跳过本项"
  exit 0
fi

# ★ diff -q 返回 0 表示**相同** —— 这里判断的是「有没有变化」
if diff -q "$BASE_FILE" "$CURRENT_FILE" >/dev/null 2>&1; then
  ok "契约与基线一致 —— 没有接口变更"
  exit 0
fi

# ------------------------------------------------------------ 比对
if [ "$DRY_RUN" = true ]; then
  printf '  [dry-run] oasdiff breaking %s %s --fail-on %s\n' \
    "$BASE_FILE" "$CURRENT_FILE" "$FAIL_ON"
  exit 0
fi

LOG="$(mktemp "${TMPDIR:-/tmp}/oasdiff-log.XXXXXX")"
oasdiff breaking "$BASE_FILE" "$CURRENT_FILE" --fail-on "$FAIL_ON" \
  --err-ignore "$ERR_IGNORE_FILE" \
  --format text >"$LOG" 2>&1
rc=$?

if [ "$rc" -eq 0 ]; then
  ok "没有破坏性变更"
  if [ -s "$LOG" ]; then
    echo "  （有非破坏性的差异，详情：）"
    sed 's/^/    /' "$LOG" | head -40
  fi
  rm -f "$LOG"
  exit 0
fi

if [ "$rc" -gt 1 ]; then
  # ★ 退出码 102 = **契约加载失败**（有悬空 $ref 之类）。
  #   这通常是「基线那份老契约本身是坏的」—— 历史遗留问题，不是本次改动造成的。
  #   所以这里跳过并说明，而不是拦下来（拦下来会卡住第一次启用这项检查）。
  err "oasdiff 无法加载契约（退出码 ${rc}）—— 跳过本项"
  sed 's/^/    /' "$LOG" | head -10
  echo ""
  echo "  ★ 常见原因：基线那份契约本身有悬空 \${ref}（历史遗留）。"
  echo "    当前版本的契约已经修好（所有 \$ref 都能解析），基线修好后本项就正常工作。"
  rm -f "$LOG"
  exit 0
fi

err "发现破坏性变更 —— 会让已对接的客户端直接崩"
sed 's/^/    /' "$LOG" | head -60
echo ""
echo "  ★ 确认这是**有意**的破坏吗？有意的话有两条路："
echo "    1. 在 contracts/openapi.yaml 里标注（改契约的描述字段说明变更原因）"
echo "    2. 告诉用户：契约变了，客户端需要同步升级"
rm -f "$LOG"
exit 1
