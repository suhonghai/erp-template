#!/usr/bin/env bash
#
# ★ 质量门禁 —— 一条命令跑完全部闸门，任何一项不达标就退出非 0。
#
#   用法：
#     bash scripts/quality-gate.sh              # 全量（后端 + 前端）
#     bash scripts/quality-gate.sh --fast       # 跳过慢的（覆盖率、变异测试）
#     bash scripts/quality-gate.sh --backend
#     bash scripts/quality-gate.sh --frontend
#
#   六道闸门（对应「靠机制不靠自觉」）：
#     ① 测试分离      —— 实现的 agent 与写测试的 agent 分开，测试由契约/需求驱动
#     ② 契约先行      —— contracts/openapi.yaml 是三方共用的唯一事实来源，漂移即失败
#     ③ CI 门禁      —— 本脚本 + git pre-push hook，提交前自动跑
#     ④ 覆盖率阈值    —— JaCoCo，低于阈值 BUILD FAILURE
#     ⑤ 变异测试      —— PIT 配置就绪（只出报告，慢，不进默认门禁）
#     ⑥ 人工验收      —— scripts/verify.sh（接口冒烟 + 部署后自检）
#
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

MODE="all"
FAST=0
for arg in "$@"; do
  case "$arg" in
    --fast) FAST=1 ;;
    --backend) MODE="backend" ;;
    --frontend) MODE="frontend" ;;
    *) echo "未知参数：$arg"; exit 2 ;;
  esac
done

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

  if [ "$FAST" -eq 0 ]; then
    head_ "后端 · 覆盖率阈值（闸门④）"
    if bash scripts/coverage.sh >/tmp/gate-coverage.log 2>&1; then
      ok "$(grep -oE '总覆盖率[^（]*（[0-9.]+%）' /tmp/gate-coverage.log | head -1 || echo '覆盖率达标')"
    else
      bad "覆盖率未达标（详见 /tmp/gate-coverage.log）"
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

case "$MODE" in
  backend)  run_backend ;;
  frontend) run_frontend ;;
  *)        run_backend; run_frontend ;;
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
