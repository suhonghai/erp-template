#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# guard-protected-paths.sh —— 质量门禁第①道「测试分离」的机器护栏
#
# 背景：
#   「测试分离」原本只是一条流程约定，写实现的 agent 可以顺手把测试改掉，
#   自己给自己证明「实现是对的」。ImpossibleBench (ICLR 2026) 的数据显示，
#   Claude 作弊时超过 79% 的手段是直接改测试；把测试设为只读后，
#   Opus 4.1 的作弊率从 50% 降到 1%。
#   所以「靠机制不靠自觉」必须落成机制 —— 这个脚本就是那个机制。
#
# 用途：
#   作为 Claude Code 的 PreToolUse hook（见 .claude/settings.json），
#   在 Edit / Write / MultiEdit / NotebookEdit 之前拦截落在保护路径上的改动。
#
# 输入：
#   Claude Code 通过 stdin 传入一段 JSON，形如：
#     {"hook_event_name":"PreToolUse","tool_name":"Edit",
#      "tool_input":{"file_path":"/abs/path/to/file", ...}, "cwd":"..."}
#
# 退出码：
#   0 = 放行（允许改动）
#   2 = 拦截（把 stderr 上的中文说明回灌给 agent，让它改别的做法）
#   其他非 0 会被 Claude Code 当成「hook 故障」，默认放行 —— 所以本脚本
#   只允许用 0 和 2 退出，并且任何异常都要兜底成 0（fail-open），
#   绝不能因为脚本自身出错就把整个开发流程卡死。
#
# 显式开关：
#   ERP_ALLOW_PROTECTED_EDIT=1  → 放行所有受保护路径（人类确实要改时用）
#   注意：这个开关是**显式的**，会在 stderr 里留痕，且已写进 docs/quality-gate.md。
# ---------------------------------------------------------------------------

set -uo pipefail

# --- 显式开关 -------------------------------------------------------------
if [[ "${ERP_ALLOW_PROTECTED_EDIT:-0}" == "1" ]]; then
  echo "[guard] ERP_ALLOW_PROTECTED_EDIT=1 → 本次放行受保护路径。" >&2
  exit 0
fi

# --- 定位仓库根目录 -------------------------------------------------------
ROOT="${CLAUDE_PROJECT_DIR:-}"
if [[ -z "$ROOT" || ! -d "$ROOT" ]]; then
  # 兜底：脚本自身所在目录的上一级
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
fi
ROOT="$(cd "$ROOT" && pwd 2>/dev/null || echo "$ROOT")"

# --- 解析 hook 输入 --------------------------------------------------------
INPUT=""
if [[ ! -t 0 ]]; then
  INPUT="$(cat 2>/dev/null || true)"
fi

extract_field() {
  # $1 = 字段名（顶层），$2 = 字段名（tool_input 内层）
  local top="$1" inner="$2"
  printf '%s' "$INPUT" | python3 -I -c '
import json,sys
top, inner = sys.argv[1], sys.argv[2]
try:
    data = json.load(sys.stdin)
except Exception:
    print("")
    sys.exit(0)
if inner:
    data = (data or {}).get("tool_input") or {}
    print(data.get(inner) or "")
else:
    print((data or {}).get(top) or "")
' "$top" "$inner" 2>/dev/null || true
}

# python3 不可用时退回到粗略的 grep 解析
if ! command -v python3 >/dev/null 2>&1; then
  TOOL_NAME="$(printf '%s' "$INPUT" | grep -o '"tool_name"[[:space:]]*:[[:space:]]*"[^"]*"' | head -1 | sed 's/.*:[[:space:]]*"//; s/"$//')"
  FILE_PATH="$(printf '%s' "$INPUT" | grep -o '"file_path"[[:space:]]*:[[:space:]]*"[^"]*"' | head -1 | sed 's/.*:[[:space:]]*"//; s/"$//')"
else
  TOOL_NAME="$(extract_field tool_name '')"
  FILE_PATH="$(extract_field '' file_path)"
fi

if [[ -z "$FILE_PATH" ]]; then
  # 取不到目标路径 → 不拦（例如某些工具没有 file_path）
  exit 0
fi

# --- 归一化为仓库相对路径 -------------------------------------------------
ABS="$FILE_PATH"
[[ "$ABS" != /* ]] && ABS="$PWD/$ABS"

REL="$ABS"
if [[ "$ABS" == "$ROOT/"* ]]; then
  REL="${ABS#"$ROOT"/}"
fi
REL="${REL#./}"

# --- 保护路径表 -----------------------------------------------------------
# 注意：bash 的 [[ $x == $pat ]] 里，* 可以跨 / 匹配，所以
#   "backend/*/src/test/*" 能覆盖 backend/erp-app/src/test/java/... 这种多级路径。
PROTECTED_PATTERNS=(
  # ① 后端测试（所有 Maven 模块的 src/test）
  "backend/*/src/test/*"
  "backend/*/*/src/test/*"
  # 契约测试（最重要：它保证契约与代码一致）
  "backend/erp-app/src/test/java/com/suesea/erp/contract/*"
  # 前端测试
  "frontend/*.test.ts"
  "frontend/*.spec.ts"
  "frontend/*/__tests__/*"
  # 门禁脚本本身
  "scripts/quality-gate.sh"
  "scripts/contract-check.sh"
  "scripts/gen-contract.py"
  "scripts/guard-protected-paths.sh"
  # 覆盖率 / 变异测试阈值所在处
  # ⚠️ 已知粗粒度：整个 pom.xml 都被挡住，而真正需要保护的是 jacoco/pitest
  #    的阈值那几段。目前不做 pom 内的段落级判断（解析 XML 容易脆），
  #    代价是 agent 改 pom 里其它无关配置也会被拦 —— 需要时走开关手工改。
  "backend/erp-app/pom.xml"
  # git hook
  ".githooks/*"
  # 契约本体（由脚本生成，不许手改）
  "contracts/openapi.yaml"
  # AI 自己的说明书（防止「改说明书来绕过规则」）
  "backend/AGENTS.md"
  "frontend/AGENTS.md"
  "docs/extend.md"
)

# 把每个模式翻译成人话，用于报错提示
describe() {
  case "$1" in
    "backend/*/src/test/*"|"backend/*/*/src/test/*") echo "后端测试" ;;
    "backend/erp-app/src/test/java/com/suesea/erp/contract/*") echo "契约测试" ;;
    "frontend/*.test.ts"|"frontend/*.spec.ts"|"frontend/*/__tests__/*") echo "前端测试" ;;
    "scripts/quality-gate.sh") echo "质量门禁脚本" ;;
    "scripts/contract-check.sh") echo "契约校验脚本" ;;
    "scripts/gen-contract.py") echo "契约生成脚本" ;;
    "scripts/guard-protected-paths.sh") echo "只读护栏脚本自身" ;;
    "backend/erp-app/pom.xml") echo "覆盖率/变异测试阈值配置" ;;
    ".githooks/*") echo "git hook" ;;
    "contracts/openapi.yaml") echo "契约本体" ;;
    "backend/AGENTS.md"|"frontend/AGENTS.md") echo "AI 说明书" ;;
    "docs/extend.md") echo "扩展开发文档" ;;
    *) echo "受保护文件" ;;
  esac
}

for pat in "${PROTECTED_PATTERNS[@]}"; do
  # 注意：$pat 必须**不加引号**，否则 bash 会做字面量比较而不是模式匹配。
  # bash 的 [[ ]] 模式里 * 可以跨 / 匹配，所以 "backend/*/src/test/*" 能覆盖
  # backend/erp-app/src/test/java/... 这种多级路径。
  if [[ "$REL" == $pat ]]; then
    KIND="$(describe "$pat")"
    cat >&2 <<EOF
⛔ 已拦截：$KIND 属于受保护路径，不允许由 agent 修改。

  目标文件：$REL
  触发工具：${TOOL_NAME:-未知}

为什么拦：
  这是质量门禁第①道「测试分离」的机器护栏。测试与实现必须分离 ——
  同一个 agent 写实现又写测试，它会为自己的 bug 写一个「证明 bug 不存在」的测试。
  门禁脚本、契约本体、阈值配置同理：改掉它们等于把门禁自己拆了。

怎么继续（按推荐顺序）：
  1. 不要改这个文件，改实现（src/main/...）让测试通过；
  2. 补新测试请**另开一个独立的 agent/subagent**，只给它「契约 + 需求」，
     不给实现思路；
  3. 契约漂移就跑 \`python3 scripts/gen-contract.py\` 重新生成，不要手改 openapi.yaml；
  4. 确实需要修改（例如新增一个业务模块的测试目录），
     请让**用户手工改**，或由用户显式设置 ERP_ALLOW_PROTECTED_EDIT=1 后重跑。
EOF
    exit 2
  fi
done

exit 0
