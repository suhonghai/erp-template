#!/usr/bin/env bash
#
# coverage.sh —— 后端覆盖率门禁脚本
#
# 用法：
#   ./scripts/coverage.sh                 # 构建 + 生成报告 + 判定门禁
#   ./scripts/coverage.sh --report        # 只读已有报告，不重新构建（本地看数用）
#   ./scripts/coverage.sh --threshold 0.5 # 临时用别的阈值判定（不覆盖 pom 里的配置）
#   ./scripts/coverage.sh --module erp-domain  # 换一个模块当门禁对象
#
# 门禁对象默认是 erp-app（唯一有覆盖率门禁阈值的模块）。
# 阈值默认从 <module>/pom.xml 的 <jacoco.line.minimum> 属性读取，
# 也就是 backend/pom.xml 里 parent 定义的、erp-app/pom.xml 里覆盖的那个值。
#
# 退出码：
#   0 = 达标
#   1 = 覆盖率低于阈值（门禁失败，CI 应该直接红）
#   2 = 用法错误 / 报告不存在
#
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
BACKEND_DIR="${ERP_BACKEND_DIR:-$ROOT_DIR/backend}"
GATE_MODULE="erp-app"
MODE="build"
THRESHOLD_OVERRIDE=""

usage() {
  awk 'NR>1 { if ($0 ~ /^#/) { sub(/^# ?/,""); print } else { exit } }' "$0"
}

while [ $# -gt 0 ]; do
  case "$1" in
    --report)    MODE="report"; shift ;;
    --threshold) THRESHOLD_OVERRIDE="${2:-}"; shift 2 ;;
    --module)    GATE_MODULE="${2:-}"; shift 2 ;;
    -h|--help)   usage; exit 0 ;;
    *) echo "未知参数：$1" >&2; usage >&2; exit 2 ;;
  esac
done

if [ ! -d "$BACKEND_DIR" ]; then
  echo "✗ 找不到后端目录：$BACKEND_DIR" >&2
  exit 2
fi

# ---------------------------------------------------------------- 构建
if [ "$MODE" = "build" ]; then
  if command -v mvn >/dev/null 2>&1; then
    MVN_CMD=(mvn)
  elif [ -x "$BACKEND_DIR/mvnw" ]; then
    MVN_CMD=("$BACKEND_DIR/mvnw")
  else
    echo "✗ 找不到 mvn，也没有可用的 mvnw" >&2
    exit 2
  fi
  echo "==> 构建并生成覆盖率报告：${MVN_CMD[*]} -pl erp-app -am verify"
  ( cd "$BACKEND_DIR" && "${MVN_CMD[@]}" -B -pl erp-app -am verify )
  BUILD_RC=$?
  if [ "$BUILD_RC" -ne 0 ]; then
    echo "✗ 构建失败（mvn 退出码 ${BUILD_RC}）—— jacoco check 门禁大概率也红了"
    echo "  继续解析已生成的报告，给出具体覆盖率数字……"
  fi
else
  echo "==> --report 模式：跳过构建，只读已有报告"
  BUILD_RC=0
fi

# ---------------------------------------------------------------- 解析 + 判定
exec python3 - "$BACKEND_DIR" "$GATE_MODULE" "$THRESHOLD_OVERRIDE" "$BUILD_RC" <<'PY'
import os, re, sys, glob
import xml.etree.ElementTree as ET

backend_dir, gate_module, threshold_override = sys.argv[1], sys.argv[2], sys.argv[3]
build_rc = int(sys.argv[4]) if len(sys.argv) > 4 else 0


def read_threshold(module):
    """从 <module>/pom.xml 里读 <jacoco.line.minimum>，读不到就退回 parent。"""
    candidates = [
        os.path.join(backend_dir, module, "pom.xml"),
        os.path.join(backend_dir, "pom.xml"),
    ]
    for pom in candidates:
        if not os.path.isfile(pom):
            continue
        with open(pom, encoding="utf-8") as fh:
            text = fh.read()
        m = re.search(r"<jacoco\.line\.minimum>([^<]+)</jacoco\.line\.minimum>", text)
        if m:
            return float(m.group(1).strip()), pom
    return None, None


def counter(el, kind):
    for c in el.findall("counter"):
        if c.get("type") == kind:
            missed, covered = int(c.get("missed")), int(c.get("covered"))
            return missed, covered
    return None, None


def pct(covered, missed):
    total = covered + missed
    return (covered / total * 100.0) if total else 0.0


threshold, threshold_src = read_threshold(gate_module)
if threshold_override:
    threshold = float(threshold_override)
    threshold_src = "命令行 --threshold 覆盖"

if threshold is None:
    print("✗ 找不到阈值配置（<jacoco.line.minimum>），无法判定门禁", file=sys.stderr)
    sys.exit(2)

reports = sorted(glob.glob(os.path.join(backend_dir, "*", "target", "site", "jacoco", "jacoco.xml")))
if not reports:
    print("✗ 找不到任何覆盖率报告（*/target/site/jacoco/jacoco.xml）", file=sys.stderr)
    print("  先跑一次 ./scripts/coverage.sh（不带 --report）", file=sys.stderr)
    sys.exit(2)

modules = []
grand_cov = grand_miss = 0
for path in reports:
    module = os.path.basename(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(path)))))
    try:
        root = ET.parse(path).getroot()
    except ET.ParseError as exc:
        print(f"✗ 报告解析失败 {path}: {exc}", file=sys.stderr)
        sys.exit(2)

    total_missed, total_covered = counter(root, "LINE")
    if total_missed is None:
        continue
    grand_cov += total_covered
    grand_miss += total_missed

    packages = []
    for pkg in root.findall("package"):
        pm, pc = counter(pkg, "LINE")
        if pm is None:
            continue
        packages.append((pkg.get("name").replace("/", "."), pc, pm, pct(pc, pm)))
    packages.sort(key=lambda x: x[3])

    modules.append({
        "module": module, "covered": total_covered, "missed": total_missed,
        "ratio": pct(total_covered, total_missed), "packages": packages,
    })

if not modules:
    print("✗ 报告里没有 LINE 计数器", file=sys.stderr)
    sys.exit(2)

modules.sort(key=lambda m: m["module"])

gate = next((m for m in modules if m["module"] == gate_module), None)

print()
print("=" * 74)
print(f"  覆盖率报告（JaCoCo）· 门禁模块：{gate_module}")
print("=" * 74)
print(f"  {'模块':<22}{'LINE 覆盖率':>14}   {'覆盖/总行':>18}")
print("  " + "-" * 70)
for m in modules:
    mark = " ★门禁" if m["module"] == gate_module else ""
    print(f"  {m['module']:<22}{m['ratio']:>12.2f}%   "
          f"{m['covered']:>8}/{m['covered'] + m['missed']:<9}{mark}")
print("  " + "-" * 70)
print(f"  {'全仓库合计':<20}{pct(grand_cov, grand_miss):>12.2f}%   "
      f"{grand_cov:>8}/{grand_cov + grand_miss:<9}")
print()

if gate:
    print(f"  --- {gate_module} 分包明细（LINE）---")
    for name, cov, miss, ratio in gate["packages"]:
        print(f"    {name:<52}{ratio:>7.2f}%  ({cov}/{cov + miss})")
    print()

if gate is None:
    print(f"✗ 门禁模块 {gate_module} 没有覆盖率报告（未参与本次构建？）", file=sys.stderr)
    sys.exit(2)

threshold_pct = threshold * 100
print("=" * 74)
if threshold_src:
    print(f"  阈值来源：{threshold_src}")
print(f"  阈值：LINE 覆盖率 ≥ {threshold_pct:.2f}%")
print(f"  实测：LINE 覆盖率   {gate['ratio']:.2f}%  （{gate_module}）")
print("=" * 74)

if gate["ratio"] + 1e-9 < threshold_pct:
    print()
    print(f"✗ 门禁失败：{gate_module} 覆盖率 {gate['ratio']:.2f}% < 阈值 {threshold_pct:.2f}%")
    print(f"  补测试到 {gate_module}/src/test/ 后重跑；")
    print(f"  阈值只许升不许降（见 backend/erp-app/pom.xml 的 jacoco.line.minimum 注释）。")
    sys.exit(1)

print()
print(f"✓ 门禁通过：{gate_module} 覆盖率 {gate['ratio']:.2f}% ≥ 阈值 {threshold_pct:.2f}%")
if build_rc != 0:
    print(f"⚠ 但构建过程本身失败了（mvn 退出码 {build_rc}）—— 不是覆盖率问题，请看上面的构建日志。")
    sys.exit(build_rc)
sys.exit(0)
PY
