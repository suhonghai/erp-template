#!/bin/bash
# 手机适配全量检查：7 个页面 × 4 个宽度
# 用法：
#   ./mobile-check.sh          # 全量（375/390/768/1440）
#   ./mobile-check.sh --quick  # 迭代用（只查 375 和 1440）
set -u
cd "$(dirname "$0")"
OUT=mobile-check-output
EXTRA=""
if [ "${1:-}" = "--quick" ]; then EXTRA="--quick"; fi

run() { # $1 名字  $2 hash  $3 auth
  echo "=================== $1 ==================="
  node ~/.claude/skills/mobile-fit/scripts/check.mjs \
    "http://localhost:9527/$2" --auth "$3" --out "$OUT/$1" $EXTRA 2>&1 | tail -20
}

run login    "#/login"        /tmp/erp-auth-noToken.json
run register "#/register"     /tmp/erp-auth-noToken.json
run index    "#/index"        /tmp/erp-auth.json
run user     "#/system/user"  /tmp/erp-auth.json
run role     "#/system/role"  /tmp/erp-auth.json
run menu     "#/system/menu"  /tmp/erp-auth.json
# ★ 个人中心的可用地址是 #/profile（静态路由 redirect 到 /profile/index）。
#   直接开 #/profile/index 会落到 404 —— 之前桌面版「变了 82%」就是这么来的。
run profile  "#/profile"       /tmp/erp-auth.json

echo
echo "===== 汇总 ====="
for p in login register index user role menu profile; do
  if [ -f "$OUT/$p/report.md" ]; then
    printf "%-10s %s\n" "$p" "$(grep -m1 '结果：' "$OUT/$p/report.md" || echo '?')"
  fi
done
