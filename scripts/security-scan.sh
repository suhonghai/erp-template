#!/usr/bin/env bash
#
# ★ 安全扫描 —— 质量门禁第 ⑦ 道闸门
#
#   用法：
#     bash scripts/security-scan.sh                    # 全量扫描（SAST + 依赖 CVE + 密钥）
#     bash scripts/security-scan.sh --dry-run          # 只打印将要执行的命令，不真跑
#     bash scripts/security-scan.sh --skip-semgrep     # 跳过 SAST
#     bash scripts/security-scan.sh --skip-deps        # 跳过依赖漏洞扫描
#     bash scripts/security-scan.sh --skip-gitleaks    # 跳过密钥扫描
#     bash scripts/security-scan.sh --strict           # 工具缺失也算失败（CI 用）
#     bash scripts/security-scan.sh --scope frontend   # 只扫 backend/ 或 frontend/
#     bash scripts/security-scan.sh --deps-scanner dependency-check   # 只用 Dependency-Check
#     bash scripts/security-scan.sh --deps-scanner both              # 两个都跑
#
#   三个工具（各自独立，缺一不影响另外两个）：
#     ① Semgrep         —— SAST 静态代码扫描，重点 OWASP Top 10 类规则
#     ② 依赖漏洞扫描     —— Trivy（默认，快）/ OWASP Dependency-Check（maven 生态更准）
#     ③ Gitleaks        —— 密钥 / 口令扫描，防止凭据进版本库
#
#   ★ 工具缺失时优雅降级：打印「跳过 + 怎么装」，脚本照样退出 0。
#     CI 里加 --strict，保证工具一定装上（缺一个就红）。
#
#   退出码：
#     0 = 通过（可能含「因工具缺失而跳过」的部分）
#     1 = 发现安全问题（或 --strict 下有工具缺失）
#     2 = 用法错误
#
#   环境变量：
#     NVD_API_KEY                 —— OWASP Dependency-Check 的 NVD API Key（可选，有更快）
#     SEMGREP_CONFIG              —— Semgrep 规则集，默认 p/owasp-top-ten
#     SEMGREP_SEVERITY            —— Semgrep 只报这个级别以上的，默认 ERROR
#                                    （想看全量设成 INFO；WARNING 会噪音很大）
#     SEMGREP_BASELINE_COMMIT     —— Semgrep 对比基线 commit（可选）。
#                                    只报「相对这个 commit 新增的问题」，存量老问题不卡。
#                                    例：SEMGREP_BASELINE_COMMIT=origin/main
#     DEPENDENCY_CHECK_NO_UPDATE  —— 设 1 则不更新本地漏洞库（配合缓存用）
#     DEPS_SCANNER                —— 同 --deps-scanner：auto / trivy / dependency-check / both
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

# ---------------------------------------------------------------- 参数
SEMGREP_CONFIG="${SEMGREP_CONFIG:-p/owasp-top-ten}"
SEMGREP_SEVERITY="${SEMGREP_SEVERITY:-ERROR}"
SEMGREP_BASELINE_COMMIT="${SEMGREP_BASELINE_COMMIT:-}"
DEPS_SCANNER="${DEPS_SCANNER:-auto}"   # auto | trivy | dependency-check | both
SCOPE="all"                  # all | backend | frontend
DRY_RUN=false
STRICT=false
SKIP_SEMGREP=false
SKIP_DEPS=false
SKIP_GITLEAKS=false

usage() {
  awk 'NR>1 { if ($0 ~ /^#/) { sub(/^# ?/,""); print } else { exit } }' "$0"
}

while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run)        DRY_RUN=true ;;
    --strict)         STRICT=true ;;
    --skip-semgrep)   SKIP_SEMGREP=true ;;
    --skip-deps)      SKIP_DEPS=true ;;
    --skip-gitleaks)  SKIP_GITLEAKS=true ;;
    --scope)          SCOPE="${2:-}"; shift ;;
    --deps-scanner)   DEPS_SCANNER="${2:-}"; shift ;;
    --semgrep-config) SEMGREP_CONFIG="${2:-}"; shift ;;
    -h|--help)        usage; exit 0 ;;
    *) echo "未知参数：$1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

case "$SCOPE" in
  all|backend|frontend) ;;
  *) echo "✗ --scope 只能是 all / backend / frontend" >&2; exit 2 ;;
esac
case "$DEPS_SCANNER" in
  auto|trivy|dependency-check|both) ;;
  *) echo "✗ --deps-scanner 只能是 auto / trivy / dependency-check / both" >&2; exit 2 ;;
esac

# ---------------------------------------------------------------- 输出
if [ -t 1 ] && [ -z "${NO_COLOR:-}" ]; then
  C_RED=$'\033[31m'; C_GRN=$'\033[32m'; C_YEL=$'\033[33m'; C_BLU=$'\033[36m'; C_OFF=$'\033[0m'
else
  C_RED=''; C_GRN=''; C_YEL=''; C_BLU=''; C_OFF=''
fi

PASS=0
FAIL=0
SKIP=0
ISSUES=()

ok()   { printf '  %s✓%s %s\n' "$C_GRN" "$C_OFF" "$1"; PASS=$((PASS+1)); }
bad()  { printf '  %s✗%s %s\n' "$C_RED" "$C_OFF" "$1"; FAIL=$((FAIL+1)); ISSUES+=("$1"); }
skip() { printf '  %s-%s %s\n' "$C_YEL" "$C_OFF" "$1"; SKIP=$((SKIP+1)); }
head_() { printf '\n%s▶ %s%s\n' "$C_BLU" "$1" "$C_OFF"; }

# 按 --scope 决定扫描目标目录
target_dir() {
  case "$SCOPE" in
    backend)  echo "backend" ;;
    frontend) echo "frontend" ;;
    *)        echo "." ;;
  esac
}

# 依赖扫描器缺失 / 报错时的处理
#   strict=true  -> 记为失败（CI 里工具必须装上）
#   strict=false -> 记为跳过（本地开发机没装很正常）
tool_missing() {
  local name="$1" install="$2"
  if [ "$STRICT" = true ]; then
    bad "$name 未安装（--strict 模式下属于失败）"
    printf '      安装方式：%s\n' "$install"
    return 1
  fi
  skip "$name 未安装 —— 跳过本项（安装方式：${install}）"
  return 0
}

# 工具健康检查 —— 装了但跑不起来（比如 Intel Mac 上的 semgrep 没有官方二进制）
# 返回 0 = 可用，1 = 不可用
tool_healthy() {
  local name="$1"; shift
  "$@" >/dev/null 2>&1
}

# 工具装了但跑不起来（126=不可执行 / 127=找不到）—— 同「缺失」处理
tool_unusable() {
  local name="$1" install="$2" rc="$3"
  if [ "$STRICT" = true ]; then
    bad "$name 无法运行（退出码 ${rc}）"
    printf '      常见原因：二进制架构不匹配（arm64 机器上装了 x86 版）、文件没有执行权限\n'
    printf '      修法：重新安装对应架构的版本（安装方式：%s）\n' "$install"
    return 1
  fi
  skip "$name 无法运行（退出码 ${rc}）—— 跳过本项（安装方式：${install}）"
  printf '      常见原因：二进制架构不匹配（Intel Mac 上 semgrep 1.183+ 没有官方二进制）、缺依赖库\n'
  return 0
}

# ---------------------------------------------------------------- ① Semgrep（SAST）
run_semgrep() {
  head_ "Semgrep · 静态代码扫描（SAST）"
  if [ "$SKIP_SEMGREP" = true ]; then
    skip "按参数跳过（--skip-semgrep）"
    return 0
  fi
  if ! command -v semgrep >/dev/null 2>&1; then
    tool_missing "Semgrep" "brew install semgrep / pipx install semgrep / pip install semgrep" || return 0
    return 0
  fi

  # 健康检查：装上了但跑不起来（最典型：Intel Mac 上 semgrep 没有官方二进制）
  if ! tool_healthy "Semgrep" semgrep --version; then
    tool_unusable "Semgrep" "brew install semgrep / pipx install semgrep" 1 || true
    return 0
  fi

  # semgrep 1.x 是 `semgrep scan`，更早的版本直接 `semgrep`
  local sub="scan"
  if ! semgrep scan --help >/dev/null 2>&1; then
    sub=""
  fi

  local cmd=(--config "$SEMGREP_CONFIG"
    --error
    --severity "$SEMGREP_SEVERITY"
    --metrics=off
    --disable-version-check
    --timeout=300
    --exclude '**/node_modules/**'
    --exclude '**/target/**'
    --exclude '**/dist/**'
    --exclude '**/.git/**'
    --exclude-binary-files
    "$(target_dir)")

  # 基线：只报相对某个 commit 新增的问题，存量老问题不算失败
  if [ -n "$SEMGREP_BASELINE_COMMIT" ]; then
    cmd+=(--baseline-commit "$SEMGREP_BASELINE_COMMIT")
  fi

  if [ "$DRY_RUN" = true ]; then
    printf '  %s[dry-run]%s semgrep %s %s\n' "$C_YEL" "$C_OFF" "$sub" "${cmd[*]}"
    return 0
  fi

  local log=/tmp/security-semgrep.log
  local rc=0
  semgrep $sub "${cmd[@]}" >"$log" 2>&1 || rc=$?
  # semgrep 退出码：0=无问题，1=发现问题（--error），其它=运行出错
  case "$rc" in
    0) ok "Semgrep 未发现 SAST 问题（规则集：${SEMGREP_CONFIG}，severity ≥ ${SEMGREP_SEVERITY}）" ;;
    1) bad "Semgrep 发现 SAST 问题（详见 ${log}）"
        grep -E "(java|ts|vue|js|py):" "$log" | head -20 || true ;;
    126|127) tool_unusable "Semgrep" "brew install semgrep / pipx install semgrep" "${rc}" || true ;;
    *) bad "Semgrep 运行出错（退出码 ${rc}，详见 ${log}）"
        printf '      常见原因：规则集拉不下来（网络/代理）、规则集名写错（当前：%s）\n' "$SEMGREP_CONFIG"
        printf '      修法：curl -I https://semgrep.dev/c/p/owasp-top-ten 验证连通性；离线环境可用 --semgrep-config 指向本地规则目录\n' ;;
  esac
  return 0
}

# ---------------------------------------------------------------- ② 依赖漏洞扫描
run_trivy() {
  head_ "Trivy · 依赖漏洞扫描（Java / Node 依赖 CVE）"
  if ! command -v trivy >/dev/null 2>&1; then
    tool_missing "Trivy" "brew install trivy / curl -sfL https://raw.githubusercontent.com/aquasecurity/trivy/main/contrib/install.sh | sh -D /usr/local/bin" || return 0
    return 0
  fi

  if ! tool_healthy "Trivy" trivy --version; then
    tool_unusable "Trivy" "brew install trivy" 1 || true
    return 0
  fi

  local cmd=(fs
    --scanners vuln
    --exit-code 1
    --severity HIGH,CRITICAL
    --ignore-unfixed
    --no-progress
    --skip-dirs '**/node_modules'
    --skip-dirs '**/target'
    --skip-dirs '**/dist'
    --skip-dirs '**/.git'
    "$(target_dir)")

  # ★ 离线扫描：本地有 Maven 依赖缓存时，不再访问 Maven Central。
  #   Trivy 扫 pom.xml 要去仓库解析**传递依赖**，而 GitHub 托管 runner 的
  #   出口 IP 常年被 Maven Central 限流（429），扫描会直接失败。
  #   CI 里已预先跑过 `mvn dependency:resolve` 填好 ~/.m2，所以可以离线。
  #   开关：TRIVY_OFFLINE_SCAN=1 强制开，=0 强制关；不设则按 ~/.m2 是否存在自动判断。
  local offline="${TRIVY_OFFLINE_SCAN:-auto}"
  if [ "$offline" = "auto" ]; then
    if [ -d "${HOME}/.m2/repository" ] && [ -n "$(ls -A "${HOME}/.m2/repository" 2>/dev/null)" ]; then
      offline=1
    else
      offline=0
    fi
  fi
  if [ "$offline" = "1" ]; then
    cmd+=(--offline-scan)
  fi

  # ★ 忽略清单：.trivyignore.yaml
  #   里面每条都写明了「为什么这个漏洞在本项目不可达」和「什么时候复查」，
  #   不是"扫描器误报所以忽略"。
  #   ★ Trivy **不会自动读 YAML 格式的 ignore 文件**（自动读的是纯文本
  #     .trivyignore），必须显式传 --ignorefile —— 实测过。
  if [ -f "${ROOT}/.trivyignore.yaml" ]; then
    cmd+=(--ignorefile "${ROOT}/.trivyignore.yaml")
  fi

  if [ "$DRY_RUN" = true ]; then
    printf '  %s[dry-run]%s trivy %s\n' "$C_YEL" "$C_OFF" "${cmd[*]}"
    return 0
  fi

  local log=/tmp/security-trivy.log
  local rc=0
  trivy "${cmd[@]}" >"$log" 2>&1 || rc=$?
  case "$rc" in
    0) ok "Trivy 未发现 HIGH/CRITICAL 依赖漏洞" ;;
    1) bad "Trivy 发现 HIGH/CRITICAL 依赖漏洞（详见 ${log}）"
        grep -E "^\S+\s+\S+\s+" "$log" | grep -E "CRITICAL|HIGH" | head -20 || true ;;
    126|127) tool_unusable "Trivy" "brew install trivy" "${rc}" || true ;;
    *) bad "Trivy 运行出错（退出码 ${rc}，详见 ${log}）"
        printf '      常见原因：漏洞库下载失败（网络）、数据库被锁\n'
        printf '      修法：trivy fs --download-db-only 单独拉库；CI 里缓存 ~/.cache/trivy\n' ;;
  esac
  return 0
}

run_dependency_check() {
  head_ "OWASP Dependency-Check · Java 依赖漏洞扫描"
  if [ ! -x "$ROOT/backend/mvnw" ]; then
    tool_missing "OWASP Dependency-Check" "需要 backend/mvnw（mvn org.owasp:dependency-check-maven:check 也能跑）" || return 0
    return 0
  fi

  local cmd="cd backend && ./mvnw -B -q org.owasp:dependency-check-maven:check \\
    -DfailBuildOnCVSS=7 -Dformats=HTML -DossindexAnalyzerEnabled=false \\
    -DoutputDirectory=target/dependency-check-report"

  if [ "$DRY_RUN" = true ]; then
    printf '  %s[dry-run]%s %s\n' "$C_YEL" "$C_OFF" "$cmd"
    return 0
  fi

  local log=/tmp/security-dependency-check.log
  local rc=0
  local -a mvn_args=(
    -B -q org.owasp:dependency-check-maven:check
    -DfailBuildOnCVSS=7
    -Dformats=HTML
    -DossindexAnalyzerEnabled=false
    -DoutputDirectory=target/dependency-check-report
  )
  # NVD API Key：可选，没有也能跑（只是慢很多）
  [ -n "${NVD_API_KEY:-}" ] && mvn_args+=("-DnvdApiKey=${NVD_API_KEY}")
  # 不更新本地漏洞库（配合 ~/.m2 缓存用，秒级完成）
  [ "${DEPENDENCY_CHECK_NO_UPDATE:-0}" = "1" ] && mvn_args+=("-DautoUpdate=false")
  (
    cd "$ROOT/backend" && ./mvnw "${mvn_args[@]}"
  ) >"$log" 2>&1 || rc=$?
  case "$rc" in
    0) ok "Dependency-Check 未发现 CVSS ≥ 7 的依赖漏洞" ;;
    126|127)
      tool_unusable "Dependency-Check" "需要可用的 backend/mvnw 和 JDK 21" "${rc}" || true ;;
    *)
      # maven 的 failBuildOnCVSS 会让构建失败 —— 要区分「查出漏洞」和「工具自己挂了」
      if grep -q "identified with vulnerabilities" "$log" 2>/dev/null; then
        bad "Dependency-Check 发现 CVSS ≥ 7 的依赖漏洞（详见 ${log}）"
        grep -oE "\[CVE-[0-9-]+\][^\n]*" "$log" | head -10 || true
      else
        bad "Dependency-Check 运行出错（退出码 ${rc}，详见 ${log}）"
        printf '      常见原因：首次运行要下载 NVD 漏洞库（很慢）、无 NVD API Key 被限流、依赖解析失败\n'
        printf '      修法：配置 NVD_API_KEY；CI 里缓存 ~/.m2/repository/org/owasp/dependency-check-data\n'
      fi
      printf '      报告：backend/target/dependency-check-report/index.html\n' ;;
  esac
  return 0
}

run_deps() {
  head_ "依赖漏洞扫描 · 依赖组件 CVE"
  if [ "$SKIP_DEPS" = true ]; then
    skip "按参数跳过（--skip-deps）"
    return 0
  fi
  case "$DEPS_SCANNER" in
    trivy)            run_trivy; return 0 ;;
    dependency-check) run_dependency_check; return 0 ;;
    both)             run_trivy; run_dependency_check; return 0 ;;
    auto)
      # auto 的取舍：
      #   Trivy —— 单二进制，漏洞库几百 MB，扫 pom.xml 和 pnpm-lock.yaml 都行，快。
      #   Dependency-Check —— Maven 生态最准，但首次要下 NVD 漏洞库（几十分钟），
      #     所以只在本地已经有缓存时才敢自动跑；否则跳过并告诉用户怎么开。
      if command -v trivy >/dev/null 2>&1; then
        run_trivy
      elif [ -d "${HOME}/.m2/repository/org/owasp/dependency-check-data" ]; then
        run_dependency_check
      else
        tool_missing "依赖扫描器（Trivy / Dependency-Check）" \
          "brew install trivy（推荐，快）；或 bash scripts/security-scan.sh --deps-scanner dependency-check（首次要下 NVD 库，较慢）" || return 0
      fi
      ;;
  esac
  return 0
}

# ---------------------------------------------------------------- ③ Gitleaks（密钥扫描）
run_gitleaks() {
  head_ "Gitleaks · 密钥 / 口令扫描"
  if [ "$SKIP_GITLEAKS" = true ]; then
    skip "按参数跳过（--skip-gitleaks）"
    return 0
  fi
  if ! command -v gitleaks >/dev/null 2>&1; then
    tool_missing "Gitleaks" "brew install gitleaks / go install github.com/gitleaks/gitleaks/v8@latest" || return 0
    return 0
  fi

  if ! tool_healthy "Gitleaks" gitleaks version; then
    tool_unusable "Gitleaks" "brew install gitleaks / go install github.com/gitleaks/gitleaks/v8@latest" 1 || true
    return 0
  fi

  # gitleaks ≥ 8.19 用 `gitleaks git`，更早的用 `gitleaks detect`
  # （`gitleaks git` 扫 git 历史；`detect` 是旧名，8.19 起标记废弃）
  local mode="detect"
  local major=0 minor=0 ver
  ver="$(gitleaks version 2>/dev/null | tr -dc '0-9.' || true)"
  if [ -n "$ver" ]; then
    major="${ver%%.*}"; minor="$(printf '%s' "$ver" | cut -d. -f2)"
    if [ "${major:-0}" -gt 8 ] || { [ "${major:-0}" -eq 8 ] && [ "${minor:-0}" -ge 19 ]; }; then
      mode="git"
    fi
  fi

  # 白名单配置里的 `[extend] useDefault` 语法要 gitleaks ≥ 8.19，
  # 旧版加载会直接报错 —— 那就干脆不加载（降级而不是失败）
  local cfg=""
  if [ -f "$ROOT/.gitleaks.toml" ]; then
    if [ "${major:-0}" -gt 8 ] || { [ "${major:-0}" -eq 8 ] && [ "${minor:-0}" -ge 19 ]; }; then
      cfg="--config $ROOT/.gitleaks.toml"
    else
      skip "gitleaks 版本过低（${ver:-未知}），跳过 .gitleaks.toml 白名单（需要 ≥ 8.19）"
    fi
  fi

  if [ "$DRY_RUN" = true ]; then
    if [ "$mode" = "git" ]; then
      printf '  %s[dry-run]%s gitleaks git %s --no-banner --redact --exit-code 1 .\n' "$C_YEL" "$C_OFF" "$cfg"
    else
      printf '  %s[dry-run]%s gitleaks detect --source . %s --no-banner --redact --exit-code 1\n' "$C_YEL" "$C_OFF" "$cfg"
    fi
    return 0
  fi

  local log=/tmp/security-gitleaks.log
  local rc=0
  if [ "$mode" = "git" ]; then
    gitleaks git $cfg --no-banner --redact --exit-code 1 . >"$log" 2>&1 || rc=$?
  else
    gitleaks detect --source . $cfg --no-banner --redact --exit-code 1 >"$log" 2>&1 || rc=$?
  fi
  case "$rc" in
    0) ok "Gitleaks 未发现密钥 / 口令" ;;
    1) bad "Gitleaks 发现疑似密钥（详见 ${log}）"
        grep -E "Finding:|Secret:|RuleID:" "$log" | head -20 || true
        printf '      若是误报：把指纹写进 .gitleaksignore 或在 .gitleaks.toml 里放行\n' ;;
    126|127) tool_unusable "Gitleaks" "brew install gitleaks / go install github.com/gitleaks/gitleaks/v8@latest" "${rc}" || true ;;
    *) bad "Gitleaks 运行出错（退出码 ${rc}，详见 ${log}）"
        printf '      常见原因：目录不是 git 仓库、配置文件写法不对\n'
        printf '      修法：gitleaks git --help；或检查 .gitleaks.toml 是否为合法 TOML\n' ;;
  esac
  return 0
}

# ---------------------------------------------------------------- 主流程
printf '%s安全扫描（质量门禁第 ⑦ 道）%s\n' "$C_BLU" "$C_OFF"
printf '  范围：%s    依赖扫描器：%s    Semgrep 规则集：%s（severity ≥ %s）\n' \
  "$SCOPE" "$DEPS_SCANNER" "$SEMGREP_CONFIG" "$SEMGREP_SEVERITY"

run_semgrep
run_deps
run_gitleaks

printf '\n%s▶ 汇总%s\n' "$C_BLU" "$C_OFF"
printf '  通过 %d 项，失败 %d 项，跳过 %d 项\n' "$PASS" "$FAIL" "$SKIP"
if [ "$FAIL" -gt 0 ]; then
  printf '  %s发现安全问题：%s\n' "$C_RED" "${ISSUES[*]}"
  exit 1
fi
if [ "$SKIP" -gt 0 ]; then
  printf '  %s部分工具缺失被跳过 —— 本地没装属正常，CI 会用 --strict 保证装上%s\n' "$C_YEL" "$C_OFF"
fi
printf '  %s安全扫描通过%s\n' "$C_GRN" "$C_OFF"
exit 0
