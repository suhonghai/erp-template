#!/usr/bin/env bash
# 契约一致性检查：契约漂移 + 契约测试
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

echo "▶ 契约漂移检查"
if python3 scripts/gen-contract.py --check; then
  echo "  ✓ 契约与后端代码一致"
else
  echo "  ✗ 契约漂移 —— 请运行 python3 scripts/gen-contract.py"
  exit 1
fi

echo "▶ 契约测试"
if (cd backend && ./mvnw -q -pl erp-app -am \
      -Dtest=OpenApiContractTest -Dsurefire.failIfNoSpecifiedTests=false test); then
  echo "  ✓ 契约测试通过"
else
  echo "  ✗ 契约测试失败"
  exit 1
fi
