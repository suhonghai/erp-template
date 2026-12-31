#!/usr/bin/env bash
#
# ★ 变异测试门禁（核心档）
#
#   变异测试在业务代码里注入错误（改返回值、删条件、改边界…），
#   如果测试没抓住，就记成 SURVIVED —— **这类测试等于没写**。
#   它衡量的是「测试到底有没有在断言行为」，而不是「代码有没有被执行过」。
#
#   两档（业界 2026 的通行分档：核心硬门禁 + 其余只出报告）：
#     core    只变异 3 个核心 service，设**硬阈值**（存活变异数 > 12 就失败）——
#             快，进 CI
#     full    变异整个 service 包，**只出报告**（threshold=0）——
#             慢（5~15 分钟），本地跑，用来发现哪些 service 的测试有缺口
#
#   用法：
#     bash scripts/mutation.sh            # 核心档（硬门禁）
#     bash scripts/mutation.sh --full     # 全量档（只出报告）
#     bash scripts/mutation.sh --report   # 只读已有报告，不重跑
#
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

PROFILE="pitest-core"
FULL=false
REPORT_ONLY=false

usage() {
  # ★ 从第 2 行起逐行打印头部注释，遇到第一行非注释就停（别写死行号，理由见 backup.sh）
  sed -n '2,${/^#/!q;s/^# \?//;p;}' "$0"
}

while [ $# -gt 0 ]; do
  case "$1" in
    --full) FULL=true; PROFILE="pitest" ;;
    --report) REPORT_ONLY=true ;;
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

if [ "$FULL" = true ]; then
  echo "▶ 变异测试（全量档 · 只出报告，不做硬门禁）"
else
  echo "▶ 变异测试（核心档 · 硬门禁：存活变异数 > 12 即失败）"
fi

REPORT_DIR="backend/erp-app/target/pit-reports"

if [ "$REPORT_ONLY" = true ]; then
  if [ ! -f "$REPORT_DIR/mutations.xml" ]; then
    warn "没有找到报告 —— 先跑：bash scripts/mutation.sh"
    exit 0
  fi
fi

if [ "$REPORT_ONLY" = false ]; then
  START=$(date +%s)
  (cd backend && ./mvnw -q -pl erp-app -am "-P${PROFILE}" test) >/tmp/mutation.log 2>&1
  rc=$?
  ELAPSED=$(( $(date +%s) - START ))

  if [ "$rc" -ne 0 ]; then
    err "变异测试未通过（退出码 ${rc}，耗时 ${ELAPSED}s）"
    grep -iE "mutation score|covered mutants|ERROR" /tmp/mutation.log | tail -8
    echo "  报告：${REPORT_DIR}/index.html"
    exit 1
  fi
  ok "耗时 ${ELAPSED}s"
fi

if [ ! -f "$REPORT_DIR/mutations.xml" ]; then
  warn "没找到报告 ${REPORT_DIR}/mutations.xml"
  exit 0
fi

# ------------------------------------------------------------ 汇总
python3 - "$REPORT_DIR/mutations.xml" <<'PYEOF'
import sys, collections
import xml.etree.ElementTree as ET

root = ET.parse(sys.argv[1]).getroot()
muts = root.findall("mutation")
if not muts:
    print("  - 没有变异记录")
    sys.exit(0)

st = collections.Counter(m.get("status") for m in muts)
killed = st.get("KILLED", 0)
survived = st.get("SURVIVED", 0)
nocov = st.get("NO_COVERAGE", 0)
total = len(muts)
score = (total - survived - nocov) / total * 100 if total else 100.0

print(f"  总变异 {total} · 杀死 {killed} · 存活 {survived} · 无覆盖 {nocov}")
print(f"  ★ 变异分数 {score:.1f}%")

worst = collections.defaultdict(lambda: [0, 0])
for m in muts:
    mc = m.find("mutatedClass")
    cls = (mc.text or "?").split(".")[-1] if mc is not None else "?"
    worst[cls][1] += 1
    if m.get("status") == "SURVIVED":
        worst[cls][0] += 1
if survived:
    print("  测试最弱的类（存活变异数）：")
    for cls, (s, t) in sorted(worst.items(), key=lambda x: -x[1][0])[:8]:
        if s:
            print(f"    - {cls}: {s}/{t} 个变异存活")
if nocov:
    print(f"  ★ {nocov} 个变异「无覆盖」—— 那些分支测试根本走不到")
PYEOF

if [ "$FULL" = true ]; then
  ok "全量档只出报告（阈值 0）"
else
  ok "核心档通过"
fi
echo "  报告：${REPORT_DIR}/index.html"
