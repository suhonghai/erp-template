#!/bin/bash
# 手机适配自检：对**所有页面**在 375 / 390 / 768 / 1440 四个宽度截图并检查。
# 页面是自动发现的 —— 后端 sys_menu 里 menuType=C 的记录就是被检查的页面，
# 新页面插了菜单记录就自动纳入检查，不用改这个脚本。
#
# 用法：
#   bash frontend/mobile-check.sh                  # 全量（375/390/768/1440）
#   bash frontend/mobile-check.sh --quick          # 迭代用（只查 375 和 1440，快一半）
#   bash frontend/mobile-check.sh --save-baseline  # 先存电脑版底图（之后才能查「电脑版有没有被改坏」）
#
# 前置条件：后端 8090 和前端 9527 都要起着。
#   后端：cd backend && ./mvnw spring-boot:run
#   前端：cd frontend && pnpm dev
# 账号默认 admin / LocalDev@12345，可用环境变量 ERP_USER / ERP_PASSWORD 覆盖。
set -u
cd "$(dirname "$0")"

OUT=mobile-check-output
EXTRA=""
BASELINE=0
for a in "$@"; do
  case "$a" in
    --quick) EXTRA="$EXTRA --quick" ;;
    --save-baseline) EXTRA="$EXTRA --save-baseline"; BASELINE=1 ;;
    *) echo "未知参数：$a（可用：--quick、--save-baseline）" >&2; exit 2 ;;
  esac
done

# ------------------------------------------------------------ 准备：登录 + 找页面
mkdir -p "$OUT"
PAGES_JSON="$OUT/.pages.json"
if ! node ../scripts/mobile-check/prepare.mjs --auth-out "$OUT/.auth.json" >"$PAGES_JSON" 2>"$OUT/.prepare.log"; then
  cat "$OUT/.prepare.log" >&2
  echo "" >&2
  echo "准备阶段失败。请先确认：" >&2
  echo "  后端 8090 起着吗？   cd backend && ./mvnw spring-boot:run" >&2
  echo "  前端 9527 起着吗？   cd frontend && pnpm dev" >&2
  echo "  账号密码对吗？       默认 admin / LocalDev@12345（可用 ERP_USER / ERP_PASSWORD 覆盖）" >&2
  exit 1
fi
cat "$OUT/.prepare.log" >&2

# ------------------------------------------------------------ 逐页检查
run() { # $1 名字  $2 url  $3 needAuth(1/0)
  echo "=================== $1 ==================="
  # 退出码 2 = 检查脚本自己崩了（本机 Chrome 偶发中途退出），重试一次；
  # 退出码 0/1 = 检查跑完了（1 只是「查出问题」，报告是有效的）
  local rc=2 attempt=1
  while [ "$attempt" -le 2 ]; do
    if [ "$3" = "1" ]; then
      node ../scripts/mobile-check/check.mjs "$2" --auth "$OUT/.auth.json" --out "$OUT/$1" $EXTRA 2>&1 | tail -20
    else
      # login / register 是公开页面，不需要登录态
      node ../scripts/mobile-check/check.mjs "$2" --out "$OUT/$1" $EXTRA 2>&1 | tail -20
    fi
    rc=${PIPESTATUS[0]}
    [ "$rc" != "2" ] && break
    echo "（$1 检查脚本异常退出，重试一次）" >&2
    attempt=$((attempt + 1))
  done
  echo -e "$1\t$rc" >>"$OUT/.status"
}

PAGE_LIST=$(node -e '
const fs = require("fs");
const pages = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
for (const p of pages) console.log([p.name, p.url, p.needAuth ? "1" : "0"].join("\t"));
' "$PAGES_JSON")

PAGE_COUNT=0
rm -f "$OUT/.status"
while IFS=$'\t' read -r NAME URL NEED_AUTH; do
  [ -z "${NAME:-}" ] && continue
  PAGE_COUNT=$((PAGE_COUNT + 1))
  run "$NAME" "$URL" "$NEED_AUTH"
done <<<"$PAGE_LIST"

echo
echo "===== 汇总（共 $PAGE_COUNT 个页面）====="
if [ "$BASELINE" = "1" ]; then
  echo "已保存电脑版底图：$OUT/*/baseline（之后去掉 --save-baseline 再跑，就会检查「电脑版有没有被改坏」）"
else
  # 汇总既打到终端，也写一份 $OUT/report.md，方便直接在编辑器里看
  SUMMARY="$OUT/report.md"
  {
    echo "# 手机适配检查总表"
    echo ""
    echo "时间：$(date '+%Y-%m-%d %H:%M:%S')　页面数：$PAGE_COUNT"
    echo ""
    echo "| 页面 | 结论 |"
    echo "| --- | --- |"
  } >"$SUMMARY"
  while IFS=$'\t' read -r NAME URL NEED_AUTH; do
    [ -z "${NAME:-}" ] && continue
    RC="$(grep -m1 "^$NAME	" "$OUT/.status" 2>/dev/null | cut -f2)"
    if [ -n "${RC:-}" ] && [ "$RC" != "0" ] && [ "$RC" != "1" ]; then
      # 退出码 2 = 检查脚本自己崩了，报告可能还是上一次的
      RESULT="**检查没跑完**（脚本退出码 ${RC}，下面这份报告可能是上一次的）"
    elif [ -f "$OUT/$NAME/report.md" ]; then
      RESULT="$(grep -m1 '结果：' "$OUT/$NAME/report.md" || grep -m1 '结论：' "$OUT/$NAME/report.md" || echo '?')"
    else
      RESULT="没有生成报告"
    fi
    printf "%-14s %s\n" "$NAME" "$RESULT"
    echo "| $NAME | $RESULT |" >>"$SUMMARY"
  done <<<"$PAGE_LIST"
  echo "" >>"$SUMMARY"
  echo "各页面的详细报告：$OUT/<页面名>/report.md" >>"$SUMMARY"
  echo "总表：$SUMMARY"
fi
