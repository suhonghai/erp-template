#!/usr/bin/env bash
#
# ★ 增量覆盖率门禁 —— 只管「本次改动涉及的代码」。
#
#   为什么需要它：仓库的**绝对值**覆盖率（0.77）会被存量代码稀释 ——
#   新加一堆完全不测的代码，只要仓库总覆盖率还 >0.77 就照样过。
#   业界 2026 的通行做法是 **new-code / diff coverage**
#   （Sonar 的 "coverage on new code"、diff-cover）。
#
#   实测对照：往生产代码里加 7 行没人测的代码 ——
#     · 绝对值门禁：80.03% ≥ 77% → **放行**
#     · 本门禁：    0.00%  < 80% → **拦下**
#
#   用法：
#     bash scripts/coverage-diff.sh                 # 与 origin/main 比
#     bash scripts/coverage-diff.sh --base v1.2.0   # 与某个 ref 比
#     bash scripts/coverage-diff.sh --report        # 只看数，不判定
#
#   环境变量：
#     COVERAGE_BASE_REF   基线 ref（默认 origin/main）
#
#   ★ 依赖：只有 **bash + python3 标准库**（不需要装任何第三方工具）——
#     diff-cover 之类的现成工具在多模块 Maven 结构下路径对不上，
#     会静默报「No lines with coverage information」—— 看着通过了，其实什么都没检查。
#
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

BASE_REF="${COVERAGE_BASE_REF:-origin/main}"
REPORT_ONLY=false
THRESHOLD_OVERRIDE=""

usage() {
  # ★ 从第 2 行起逐行打印头部注释，遇到第一行非注释就停（别写死行号，理由见 backup.sh）
  sed -n '2,${/^#/!q;s/^# \?//;p;}' "$0"
}

while [ $# -gt 0 ]; do
  case "$1" in
    --base) shift; [ $# -gt 0 ] || { echo "✗ --base 需要一个 ref" >&2; exit 2; }; BASE_REF="$1" ;;
    --report) REPORT_ONLY=true ;;
    --threshold) shift; [ $# -gt 0 ] || { echo "✗ --threshold 需要一个数字" >&2; exit 2; }; THRESHOLD_OVERRIDE="$1" ;;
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

echo "▶ 增量覆盖率（只管本次改动的代码 · 基线 ${BASE_REF}）"

# ------------------------------------------------------------ 基线
if ! git rev-parse --verify "$BASE_REF" >/dev/null 2>&1; then
  # ★ 跳过用**退出码 3**（0=达标，1=不达标，3=跳过）——
  #   否则调用方分不清「检查过了没问题」和「压根没检查」，
  #   门禁会在根本没跑的情况下显示绿色。
  warn "基线 ref '$BASE_REF' 不存在 —— 跳过本项"
  warn "  （本地没 fetch 过远端时会这样；CI 里会 checkout 完整历史）"
  exit 3
fi

# ------------------------------------------------------------ 找报告
REPORTS=()
while IFS= read -r f; do
  REPORTS+=("$f")
done < <(find backend -path "*/target/site/jacoco/jacoco.xml" -type f 2>/dev/null | sort)

if [ "${#REPORTS[@]}" -eq 0 ]; then
  warn "没有找到 JaCoCo XML 报告 —— 跳过本项"
  warn "  先跑：bash scripts/coverage.sh"
  exit 3
fi

# ------------------------------------------------------------ 阈值
THRESHOLD=""
if [ -n "$THRESHOLD_OVERRIDE" ]; then
  THRESHOLD="$THRESHOLD_OVERRIDE"
else
  for pom in backend/erp-app/pom.xml backend/pom.xml; do
    [ -f "$pom" ] || continue
    THRESHOLD=$(grep -oE "<jacoco\.diff\.line\.minimum>[^<]+" "$pom" 2>/dev/null | head -1 | sed 's/.*>//')
    [ -n "$THRESHOLD" ] && break
  done
fi

# ------------------------------------------------------------ 算
ARGS=(--base "$BASE_REF" --repo-root "$ROOT")
if [ -n "$THRESHOLD" ] && [ "$REPORT_ONLY" = false ]; then
  ARGS+=(--threshold "$THRESHOLD")
fi

LOG="$(mktemp "${TMPDIR:-/tmp}/coverage-diff.XXXXXX")"
trap 'rm -f "$LOG"' EXIT

python3 scripts/coverage_diff.py "${ARGS[@]}" "${REPORTS[@]}" >"$LOG" 2>&1
rc=$?

cat "$LOG"

if [ "$REPORT_ONLY" = true ]; then
  exit 0
fi

if [ "$rc" -eq 0 ]; then
  ok "增量覆盖率达标"
  exit 0
fi

if [ "$rc" -gt 1 ]; then
  err "增量覆盖率计算出错（退出码 ${rc}）"
  exit 1
fi

err "增量覆盖率不达标 —— 本次改动里有代码没被测试覆盖"
echo "  ★ 补测试，**不要下调阈值**。"
echo "    阈值在 backend/erp-app/pom.xml 的 <jacoco.diff.line.minimum>（只许升不许降）。"
exit 1
