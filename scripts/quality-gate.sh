#!/usr/bin/env bash
#
# ★ 质量门禁 —— 一条命令跑完全部闸门，任何一项不达标就退出非 0。
#
#   用法：
#     bash scripts/quality-gate.sh              # 全量（后端 + 前端 + 安全）
#     bash scripts/quality-gate.sh --fast       # 跳过慢的（覆盖率、依赖 CVE 扫描）
#     bash scripts/quality-gate.sh --backend
#     bash scripts/quality-gate.sh --frontend
#     bash scripts/quality-gate.sh --security   # 只跑安全扫描
#     bash scripts/quality-gate.sh --skip-security   # 本地临时跳过第⑦道（CI 里直接被拒）
#
#   七道闸门（对应「靠机制不靠自觉」）：
#     ① 测试分离      —— 实现的 agent 与写测试的 agent 分开，测试由契约/需求驱动
#     ② 契约先行      —— contracts/openapi.yaml 是三方共用的唯一事实来源，漂移即失败
#     ③ CI 门禁      —— 本脚本 + git pre-push hook + GitHub Actions，提交前自动跑
#     ④ 覆盖率阈值    —— JaCoCo，低于阈值 BUILD FAILURE
#     ⑤ 变异测试      —— PIT 配置就绪（只出报告，慢，不进默认门禁）
#     ⑥ 人工验收      —— scripts/verify.sh（接口冒烟 + 部署后自检）
#     ⑦ 安全扫描      —— SAST + 依赖 CVE + 密钥扫描（scripts/security-scan.sh）
#
#   ★ --fast 的语义（安全扫描怎么处理）：
#     覆盖率要跑一遍完整构建，慢 —— 跳过。
#     依赖 CVE 扫描要拉漏洞库，最慢 —— 跳过。
#     但 SAST（Semgrep）和密钥扫描（Gitleaks）**始终跑** ——
#     它们才是抓 AI 生成代码问题最快的一环，而且不依赖漏洞库。
#     换句话说：--fast 只砍「慢」，不砍「关键」。
#     本机没装这些工具时会优雅跳过（打印怎么装），不会让门禁假红；
#     CI 里（CI=true）会自动切到严格模式，工具缺失直接失败。
#
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

MODE="all"
FAST=0
SKIP_SECURITY=0
for arg in "$@"; do
  case "$arg" in
    --fast) FAST=1 ;;
    --backend) MODE="backend" ;;
    --frontend) MODE="frontend" ;;
    --security) MODE="security" ;;
    --skip-security) SKIP_SECURITY=1 ;;
    *) echo "未知参数：$arg"; exit 2 ;;
  esac
done

# ★ --skip-security 只给本地用；CI 里不接受任何绕过 —— 远端门禁必须是硬的
if [ "$SKIP_SECURITY" -eq 1 ] && { [ "${CI:-}" = "true" ] || [ -n "${GITHUB_ACTIONS:-}" ]; }; then
  echo "✗ CI 环境下不接受 --skip-security —— 远端门禁不允许绕过"
  exit 2
fi

PASS=0
FAIL=0
FAILED=()

ok()   { printf '  \033[32m✓\033[0m %s\n' "$1"; PASS=$((PASS+1)); }
bad()  { printf '  \033[31m✗\033[0m %s\n' "$1"; FAIL=$((FAIL+1)); FAILED+=("$1"); }
note() { printf '  \033[33m-\033[0m %s\n' "$1"; }
head_() { printf '\n\033[1m%s\033[0m\n' "$1"; }

run_backend() {
  head_ "后端 · 编译与测试（闸门①③）"
  if (cd backend && ./mvnw -q test >/tmp/gate-backend.log 2>&1); then
    n=$(grep -oE "Tests run: [0-9]+, Failures: 0, Errors: 0" /tmp/gate-backend.log | tail -1)
    ok "mvn test 全绿 ${n}"
  else
    bad "mvn test 失败（详见 /tmp/gate-backend.log）"
    grep -E "Tests run:.*(Failures: [1-9]|Errors: [1-9])" /tmp/gate-backend.log | head -5
  fi

  head_ "后端 · 接口契约一致性（闸门②）"
  if python3 scripts/gen-contract.py --check >/tmp/gate-contract.log 2>&1; then
    ok "契约与后端代码一致"
  else
    bad "契约漂移：$(tail -1 /tmp/gate-contract.log)"
  fi

  # ★ 破坏性变更检测：契约「和代码一致」不等于「对客户端安全」——
  #   删接口、把必填字段改成可选、改字段类型，契约和代码都一致，但客户端会崩。
  head_ "后端 · 契约破坏性变更（闸门②）"
  if bash scripts/contract-breaking-check.sh >/tmp/gate-breaking.log 2>&1; then
    ok "没有破坏性契约变更"
  else
    bad "契约破坏性变更（详见 /tmp/gate-breaking.log）"
  fi

  if [ "$FAST" -eq 0 ]; then
    head_ "后端 · 覆盖率阈值（闸门④）"
    if bash scripts/coverage.sh >/tmp/gate-coverage.log 2>&1; then
      ok "$(grep -oE '总覆盖率[^（]*（[0-9.]+%）' /tmp/gate-coverage.log | head -1 || echo '覆盖率达标')"
    else
      bad "覆盖率未达标（详见 /tmp/gate-coverage.log）"
    fi

    # ★ 增量覆盖率：只管「本次改动涉及的代码行」。
    #   绝对值会被存量代码稀释 —— 新加一堆不测的代码照样过（实测放行过）。
    head_ "后端 · 增量覆盖率（闸门④）"
    bash scripts/coverage-diff.sh >/tmp/gate-coverage-diff.log 2>&1
    diff_rc=$?
    if [ "$diff_rc" -eq 0 ]; then
      ok "$(grep -oE '增量覆盖率：[0-9.]+%' /tmp/gate-coverage-diff.log | head -1 || echo '增量覆盖率达标')"
    elif [ "$diff_rc" -eq 3 ]; then
      # ★ 跳过（缺基线/缺报告）—— **不能算通过**。
      #   跳过时脚本退出码是 3，这里如实标出来，
      #   免得门禁在根本没检查的情况下显示绿色。
      note "增量覆盖率**被跳过**，未真正检查（详见 /tmp/gate-coverage-diff.log）"
    else
      bad "增量覆盖率不达标（详见 /tmp/gate-coverage-diff.log）"
    fi
  else
    note "跳过覆盖率（--fast）"
  fi
}

run_frontend() {
  head_ "前端 · 单元测试（闸门①③）"
  if (cd frontend && pnpm test >/tmp/gate-frontend.log 2>&1); then
    ok "vitest 全绿 $(grep -oE 'Tests +[0-9]+ passed' /tmp/gate-frontend.log | tail -1)"
  else
    bad "前端测试失败（详见 /tmp/gate-frontend.log）"
  fi

  head_ "前端 · 类型检查（闸门③）"
  if (cd frontend && pnpm exec vue-tsc --noEmit >/tmp/gate-typecheck.log 2>&1); then
    ok "vue-tsc 0 错误"
  else
    bad "类型检查有 $(grep -cE 'error TS' /tmp/gate-typecheck.log) 个错误（详见 /tmp/gate-typecheck.log）"
  fi
}

run_security() {
  head_ "安全扫描（闸门⑦）"
  if [ "$SKIP_SECURITY" -eq 1 ]; then
    note "跳过（--skip-security）"
    return 0
  fi
  # CI 里必须保证工具真的装上了：CI=true 时切严格模式，缺工具直接失败。
  local extra=""
  if [ "${CI:-}" = "true" ] || [ -n "${GITHUB_ACTIONS:-}" ]; then
    extra="--strict"
  fi
  # --fast 只跳过最慢的一环：依赖 CVE 扫描（要拉漏洞库）。
  # SAST 和密钥扫描始终跑 —— 它们不依赖漏洞库，却是最快抓出问题的两项。
  if [ "$FAST" -eq 1 ]; then
    extra="$extra --skip-deps"
  fi
  if bash scripts/security-scan.sh $extra >/tmp/gate-security.log 2>&1; then
    ok "安全扫描通过 —— $(grep -E '通过 [0-9]+ 项' /tmp/gate-security.log | tail -1 | tr -d ' ')"
  else
    bad "安全扫描未通过（详见 /tmp/gate-security.log）"
    grep -E '✗|发现安全问题' /tmp/gate-security.log | head -10 || true
  fi
}

case "$MODE" in
  backend)  run_backend ;;
  frontend) run_frontend ;;
  security) run_security ;;
  *)        run_backend; run_frontend; run_security ;;
esac

head_ "汇总"
printf '  通过 %d 项，失败 %d 项\n' "$PASS" "$FAIL"
if [ "$FAIL" -gt 0 ]; then
  printf '  失败项：\n'
  for i in "${FAILED[@]}"; do printf '    - %s\n' "$i"; done
  exit 1
fi
printf '  \033[32m全部通过\033[0m\n'
exit 0
