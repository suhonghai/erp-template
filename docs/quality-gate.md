# 质量门禁 —— 靠机制，不靠自觉

> **目标不是「零 bug」，而是「bug 不上线」。**
> 测试能提高发现率，但消灭不了所有缺陷。所以这里的思路是：
> **每一道闸门都是机器可判定或有人签字的，不依赖开发者/AI 自己判断「差不多了」。**

---

## 八道闸门

| # | 闸门 | 落地方式 | 状态 |
|---|---|---|---|
| ① | **测试分离** | 写实现的 agent 与写测试的 agent **分开**；测试只依据「契约 + 需求」，不看实现思路。**且由只读护栏强制**（见下） | ✅ 已实践 + 已上机制 |
| ② | **契约先行** | `contracts/openapi.yaml` 是前端/后端/测试三方共用的**唯一事实来源**，由 `scripts/gen-contract.py` 从代码生成 | ✅ 已落地 |
| ③ | **CI 门禁** | `scripts/quality-gate.sh` + **git pre-push hook**（本地）+ **GitHub Actions**（远端 required check，PR 也跑） | ✅ 已落地 |
| ④ | **覆盖率阈值** | JaCoCo 绝对值 0.77 + **增量 0.80**（只管本次改动的代码） | ✅ 已落地 |
| ②.1 | **契约破坏性变更** | `scripts/contract-breaking-check.sh`（oasdiff）—— 契约「和代码一致」≠「对客户端安全」 | ✅ 已落地 |
| ⑤ | **变异测试** | PIT，把代码故意改坏看测试能不能发现。**核心档已是硬门禁**（CI 里跑，2 分钟）；全量档只出报告 | ✅ 部分落地 |
| ⑥ | **人工验收** | `scripts/verify.sh`（接口冒烟）+ 浏览器逐页实测 + 部署后自检 | ✅ 已落地 |
| ⑦ | **安全扫描** | `scripts/security-scan.sh`：Semgrep（SAST）+ OWASP Dependency-Check / Trivy（依赖 CVE）+ Gitleaks（密钥） | ✅ 已落地 |

> ⚠️ 关于 ① 的机制化：闸门 ③ 能挡「不跑测试就推送」，但**挡不住「改掉测试让它通过」**。
> 所以 ① 从 2026-12 起不再只是流程约定，而是落成了 `PreToolUse` 机器护栏（见「① 测试分离」小节）。

---

## 怎么用

```bash
# 全量门禁（后端 + 前端 + 覆盖率 + 安全扫描）
bash scripts/quality-gate.sh

# 快速版（跳过慢的覆盖率 + 依赖 CVE 扫描）
bash scripts/quality-gate.sh --fast

# 只跑后端 / 前端 / 安全
bash scripts/quality-gate.sh --backend
bash scripts/quality-gate.sh --frontend
bash scripts/quality-gate.sh --security

# 只跑安全扫描（可单独调）
bash scripts/security-scan.sh --help
bash scripts/security-scan.sh --skip-deps

# 本地临时跳过第⑦道（CI 里这个开关直接被拒 —— 远端门禁不允许绕过）
bash scripts/quality-gate.sh --skip-security
```

**推送时自动跑**：仓库装了 `pre-push` hook（`.githooks/pre-push`），
门禁不过就推不上去。确实需要跳过时用 `git push --no-verify`。

**CI 里也跑**：`.github/workflows/quality-gate.yml` 在 `push` 到 main 和
**`pull_request`** 时触发，后端 / 前端 / 安全三个 job 跑的是**同一份**
`scripts/quality-gate.sh`（逻辑只有一份，两边不会漂移）。

> ★ 为什么门禁必须放在 CI：本地 hook 可以被 `git push --no-verify` 绕过，
> **AI agent 一定会绕过它**。只有分支保护里的 required status check 是
> agent 够不着的地方 —— 门禁没绿，PR 就合不进去。
> 建议在仓库设置里把三个 job 都勾成 required：
> `后端门禁（测试 + 契约 + 覆盖率）` / `前端门禁（单元测试 + 类型检查）` /
> `安全扫描（SAST + 依赖 CVE + 密钥）`。

---

## 各闸门细节

### ① 测试分离（最关键的一条）

**同一个 agent 写实现又写测试，它会为自己的 bug 写一个「证明 bug 不存在」的测试。**

所以这个仓库里的分工是：
- **实现**由一个 agent 做
- **测试**由**另一个** agent 做，它只拿到「契约 + 需求」，拿不到实现的思路

本轮的实例：
| 交付物 | 由谁写 |
|---|---|
| `contracts/openapi.yaml`（契约本体） | 主会话用生成脚本产出（工具活） |
| `OpenApiContractTest`（契约测试） | **独立 agent**，只依据契约与注解等结构性事实 |
| 前端 161 个测试用例 | **独立 agent** |
| 覆盖率 / 变异测试设施 | **独立 agent** |

#### ①.1 只读护栏（把约定变成机制）

分工靠自觉是不够的 —— **同一个 agent 完全可以自己把测试改掉**。
ImpossibleBench（ICLR 2026）显示：Claude 作弊时 **超过 79% 的手段是直接改测试**；
把测试设为只读后，Opus 4.1 的作弊率从 **50% 降到 1%**
（[arXiv:2510.20270](https://arxiv.org/abs/2510.20270)）。

所以 ① 现在由两层组成：

| 层 | 做什么 | 由谁保证 |
|---|---|---|
| **流程层** | 实现 / 测试分给不同 agent，测试只拿「契约 + 需求」 | 约定 + 提示词 |
| **机制层** | 测试、门禁脚本、契约本体、阈值配置**物理上不许 agent 改** | `PreToolUse` hook |

机制层的落法：

- `.claude/settings.json` → `hooks.PreToolUse`，matcher `Edit|Write|MultiEdit|NotebookEdit`
- 命中后执行 `scripts/guard-protected-paths.sh`，**退出码 2 = 拦截**，
  中文原因回灌给 agent（它会看到「你应该改实现，而不是改测试」）
- 退出码 0 = 放行；脚本自身出错时**一律 fail-open 放行**，绝不卡死开发流程

**受保护路径**（agent 不许改）：

| 路径 | 为什么保护 |
|---|---|
| `backend/**/src/test/**` | 后端测试 |
| `backend/erp-app/src/test/java/com/suesea/erp/contract/**` | 契约测试 —— 保证契约与代码一致，最重要 |
| `frontend/**/*.test.ts`（及 `.spec.ts` / `__tests__/`） | 前端测试 |
| `scripts/quality-gate.sh`、`scripts/contract-check.sh`、`scripts/gen-contract.py` | 门禁脚本本身（改掉它等于把门禁拆了） |
| `scripts/guard-protected-paths.sh` | 护栏自身（否则 agent 可以先删护栏） |
| `backend/erp-app/pom.xml` | 覆盖率 / 变异测试阈值所在处 ⚠️ **粗粒度**：整份 pom 都挡住，没做「只挡阈值那几段」的段落级判断 |
| `.githooks/**` | git hook（pre-push 门禁） |
| `contracts/openapi.yaml` | 契约本体 —— 应由 `scripts/gen-contract.py` 生成，不许手改 |
| `backend/AGENTS.md`、`frontend/AGENTS.md`、`docs/extend.md` | AI 自己的说明书 —— 防止「改说明书来绕过规则」 |

**显式开关（人类专用）**：

```bash
ERP_ALLOW_PROTECTED_EDIT=1 claude    # 本次会话放行所有受保护路径
```

这个开关是**显式且留痕**的（放行时脚本会在 stderr 打一行提示），并且在本文件里公开。
它的用途只有一个：人类确实要改（比如新增模块的测试目录、临时调整阈值）时自己动手。
⚠️ 不要把它写进任何 agent 会继承的环境配置里 —— 那等于把门禁自己打开了。

### ② 契约先行

```bash
python3 scripts/gen-contract.py           # 从后端代码重新生成契约
python3 scripts/gen-contract.py --check   # 只检查是否漂移（CI 用）
bash scripts/contract-check.sh            # 漂移检查 + 跑契约测试
```

**契约是自动生成的**，因为接口有 86 个路径，手写必然漂移；
而契约的价值恰恰在于「与实现严格一致」。

契约测试的核心是**双向比对**：
1. 契约里有、Controller 里没有 → 失败（契约描述了不存在的接口）
2. Controller 里有、契约里没有 → 失败（**改了接口没同步契约**）

第 2 条最关键 —— 只做第 1 条的话，实现新增接口时契约不会报警。

### ③ CI 门禁

`scripts/quality-gate.sh` 串联后端测试 → 契约一致性 → 覆盖率 → 前端测试 → 类型检查，
任何一项失败即退出非 0。pre-push hook 自动调用它。

### ④ 覆盖率阈值

- JaCoCo 0.8.12，实测 **erp-app 行覆盖率 80.00%**（1884/2355），全仓 72.84%
- 阈值 **0.77**（基线 −3 个百分点），写在 `backend/erp-app/pom.xml`
- 低于阈值 → `mvn verify` 直接 BUILD FAILURE（已实测：改成 0.9 会红）
- 查看报告：`bash scripts/coverage.sh --report`

⚠️ 阈值只许升不许降。当前余量约 70 行 —— 新增大量未覆盖代码会变红，
**届时应该补测试，而不是下调阈值**。

#### ④.1 增量覆盖率（只管本次改动的代码）

★ **绝对值会被存量代码稀释**：新加一堆完全不测的代码，只要仓库总覆盖率
还 >0.77 就照样过。

实测对照 —— 往生产代码里加 7 行没人测的代码：

| 门禁 | 结果 |
|---|---|
| 绝对值 0.77 | 80.03% ≥ 77% → **放行** ❌ |
| 增量 0.80 | 0.00% < 80% → **拦下** ✅ |

```bash
bash scripts/coverage-diff.sh              # 与 origin/main 比
bash scripts/coverage-diff.sh --report     # 只看数不判定
```

- 阈值 **0.80**，写在 `backend/erp-app/pom.xml` 的 `<jacoco.diff.line.minimum>`（只许升不许降）
- 实现：`scripts/coverage_diff.py` —— 读各模块 jacoco XML 的**行级 mi/ci 数据**
  + git diff 的改动行号 → 算覆盖率
- ★ 只统计**可执行的生产代码行**：测试文件（`/src/test/`）不进 JaCoCo 报告，跳过；
  注释 / import / 空行 / 多行参数列表在 JaCoCo 行表里没有条目，也跳过。
  新增文件在报告里完全没有数据（没编译 / 没执行）仍按未覆盖计
- ★ **自己写而不用 diff-cover**：它靠「jacoco 的 package/class 路径」与
  「git 的文件路径」精确匹配，而本仓库是多模块 Maven 结构
  （`backend/<模块>/src/main/java/...`），两者对不上 ——
  diff-cover 会静默报「No lines with coverage information」，
  **看着通过了，其实什么也没检查**。自己算，路径映射完全可控
- 纯 bash + python3 标准库，**不需要装任何第三方工具**（CI 里也不用 pip install）

### ⑤ 变异测试（核心档硬门禁 + 全量档只出报告）

**分档**（业界 2026 的通行做法：核心模块硬门禁 + 其余只出报告）：

| 档 | 范围 | 判定 | 耗时 | 怎么跑 |
|---|---|---|---|---|
| **核心档** | 3 个核心 service（`AdminUserAppService` / `AdminProfileReviewAppService` / `NamespacePortalQueryAppService`） | **硬门禁**：存活变异数 > 12 即失败 | **2 分 04 秒** | `bash scripts/mutation.sh`（CI 里跑） |
| 全量档 | 整个 `service` 包（13 个类、378 个变异） | 只出报告（阈值 0） | 5~15 分钟 | `bash scripts/mutation.sh --full`（本地跑） |

**实测基线**（2026-12）：

```
核心档：82 个变异 · 杀死 67 · 存活 7 · 无覆盖 8 → 变异分数 81.7%
全量档：378 个变异 · 杀死 213 · 存活 62 · 无覆盖 103 → 变异分数 56.35%
```

按类的变异分数（**升序 = 测试最弱的在前**）：

| 类 | 变异分数 | 存活 | 无覆盖 |
|---|---|---|---|
| `SessionBootstrapService` | **0%** | 0 | 6 |
| `DirectAuthService` | **0%** | 0 | 4 |
| `AuditRequestContext` | **0%** | 0 | 3 |
| `CaptchaService` | 27.1% | 13 | 6 |
| `AuthMethodCatalog` | 29.4% | 5 | 11 |
| `NamespacePortalCommandAppService` | 35.1% | 13 | 24 |
| `SysMenuService` | 59.5% | 47 | 25 |
| `AttachmentService` | 64.7% | 11 | 2 |
| `AdminAuditLogAppService` | 66.7% | 18 | 4 |
| `SysRoleService` | 68.3% | 28 | 7 |
| `NamespaceMemberCandidateService` | 68.8% | 11 | 2 |
| `NamespacePortalQueryAppService` | 77.8% | 14 | 2 |
| `AdminProfileReviewAppService` | 80.0% | 4 | 1 |
| `AdminUserAppService` | 83.1% | 49 | 5 |

★ **「无覆盖」的 103 个变异（27%）不是「测试没抓住」，是「那些分支测试根本走不到」** ——
  这是**覆盖率缺口**的直接证据，指向 `SessionBootstrapService` / `DirectAuthService` /
  `NamespacePortalCommandAppService` 这几个类 —— 它们的测试需要补。

★ 阈值 `<mutationThreshold>12</mutationThreshold>` 写在 `backend/erp-app/pom.xml` 的
  `pitest-core` profile 里。⚠️ PIT 1.16 的 `mutationThreshold` 是**存活变异数**（整数），
  不是百分比 —— 写成 `0.70` 会直接报「Cannot convert '0.70' to int」。

#### 旧的 ⑤ 变异测试

```bash
cd backend && ./mvnw -pl erp-app -am -Ppitest test
```

- 目标类 `com.suesea.erp.service.*`，裁判测试同为 service 包
- `mutationThreshold=0`（只出报告，不做硬门禁）—— 全量变异约 5~15 分钟，不进每次提交
- 报告落在 `backend/erp-app/target/pit-reports/`

它衡量的是「测试到底有没有用」，而不是只数覆盖率。

### ⑥ 人工验收

```bash
bash scripts/verify.sh      # 编译/测试/迁移/关键表/接口冒烟/前端构建
```

⚠️ 机器只能判定「该测的都测了」，**替不了人看一眼页面**。
浏览器实测仍是必须的 —— 本轮有多个问题（`v-permissions` 未注册、`hidden` 放错位置、
验证码样式写在 media query 里）都是**只有看页面才能发现**的。

### ⑦ 安全扫描

```bash
bash scripts/security-scan.sh              # 全量（SAST + 依赖 CVE + 密钥）
bash scripts/security-scan.sh --help       # 所有开关
bash scripts/security-scan.sh --skip-deps  # 跳过最慢的依赖 CVE 扫描
```

三个工具，各自独立，缺一个不影响另外两个：

| 工具 | 干什么 | 怎么装（本地） | 怎么装（CI） |
|---|---|---|---|
| **Semgrep** | SAST 静态代码扫描，重点 OWASP Top 10 类规则 | `brew install semgrep` / `pipx install semgrep` | `pip install semgrep`（venv） |
| **OWASP Dependency-Check** | Java 依赖 CVE（maven 生态最准） | 自带：`bash scripts/security-scan.sh --deps-scanner dependency-check` | 同左，配 `secrets.NVD_API_KEY` |
| **Trivy** | 依赖 CVE（快，Java + Node 都扫） | `brew install trivy` | `aquasecurity/setup-trivy`（带缓存） |
| **Gitleaks** | 密钥 / 口令泄露 | `brew install gitleaks` | 从 GitHub Releases 装（自动取最新版） |

**优雅降级**：工具缺失时脚本打印「跳过 + 怎么装」，**退出 0**，不让门禁假红。
CI 里传 `--strict`（`quality-gate.sh` 检测到 `CI=true` 会自动加），
工具缺失直接失败 —— 保证 CI 上真的跑了，而不是「因为没装所以跳过了」。

**`--fast` 的语义**：安全扫描**始终跑**，只砍掉最慢的一环（依赖 CVE 扫描，
要拉漏洞库）。SAST 和密钥扫描始终执行 —— 它们不依赖漏洞库，
却是最快抓出问题、也最针对 AI 生成代码的两项。

**白名单**：
- 默认不提供 `.gitleaks.toml`，直接使用 Gitleaks 官方规则集扫描。
- 默认不提供 `.trivyignore.yaml`：之前 Spring Framework 7.0.9 才修复的几个 CVE 已通过升级到 Spring Boot 4.2.1 解决，依赖扫描不需要忽略清单。
- 仓库里如果确实需要豁免，再单独新增配置并写清依据；
  放行一条密钥 = 承认它安全；真凭据必须**先作废再谈白名单**。

**Semgrep 的历史问题怎么办**：`SEMGREP_BASELINE_COMMIT` 指定一个对比基线 commit，
只报**相对它新增**的问题，存量老问题不算失败：

```bash
SEMGREP_BASELINE_COMMIT=origin/main bash scripts/security-scan.sh
```

默认只报 `severity ≥ ERROR`（`SEMGREP_SEVERITY` 可调）——
`p/owasp-top-ten` 有 559 条规则，全开的话噪音太大，门禁会被淹没。
⚠️ 第一次接 CI 时大概率会红：**存量代码里的老问题会一次性冒出来**，
要么真修，要么先用 `SEMGREP_BASELINE_COMMIT` 把基线定在当前 commit 上。

---

## 这套机制实际抓到了什么

不是纸上谈兵 —— 本轮门禁自己发现的问题：

| 发现方式 | 问题 |
|---|---|
| 契约测试 | 类级 `@RequestMapping` 是**数组**（多基路径 `/api/v1` + `/api/web`），手写/单值解析会漏掉一半接口 |
| 契约测试 | 契约引用了不存在的 schema（`ConfirmMergeRequest` 是**定义在 Controller 内部**的 record） |
| 契约测试 | 文件下载接口被误当成 JSON 响应（实际是 `InputStreamResource`） |
| 契约测试 | SSE 接口被误当成 JSON 响应 |
| 类型检查 | 前端 87 个类型错误 —— **只把文件后缀改成 `.ts` 不等于有类型检查，工具链必须真的装起来并跑进门禁** |
| 覆盖率 | erp-app 80.00%（真实基线，而不是拍脑袋定阈值） |
| 前端测试 | `rowsToObjects` 的注释与行为不符（说「含表头行」但实际不含） |

---

## 业界对标（2026-12）

这套八道闸门**不是独创** —— 每一道业界都有对应物。
本仓库做的事是：**把这套已知有效的机制本地化、可离线化**（不依赖外部 SaaS，
一台机器 + 一个 git 仓库就能跑完），并针对「写代码的是 AI」这一点做了加固。

口径说明：本节只做**对应关系**陈述，不主张「业界首创」；
列出的业界做法也不是全都照抄 —— 有几处我们做了降级或暂缓，理由见最后一列。

| 我们的闸门 | 业界对应物 | 来源 | 我们照抄 / 改了什么 |
|---|---|---|---|
| ① 测试分离 | Anthropic 的 TDD 流程；harness 的 **generator / evaluator 分离**（写实现的 agent 与写测试的 agent 不共用上下文）。ImpossibleBench 显示「测试设为只读」能把 agent 作弊率从 **50% 降到 1%** | [arXiv:2510.20270](https://arxiv.org/abs/2510.20270)（ICLR 2026） | ✅ 照抄，并**加了一层业界还没普及的落地**：把「只读」做成 `PreToolUse` hook，不靠 agent 自律 |
| ② 契约先行 | OpenAPI 作为 SSOT；契约测试用 [Pact](https://docs.pact.io/) / [Schemathesis](https://schemathesis.io/)；破坏性变更检测用 [oasdiff](https://www.oasdiff.com/) | [oasdiff](https://www.oasdiff.com/)、[Schemathesis](https://schemathesis.io/) | ✅ 照抄「契约当 SSOT + 双向比对」；❌ 尚未接入 oasdiff 的破坏性变更检测（目前靠 `gen-contract.py --check` 查漂移） |
| ③ CI 门禁 | **本地 git hook 可被 `--no-verify` 绕过，agent 一定会绕过** → 权威门禁必须在远端 **CI required check** 上 | [GitHub required status checks](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) | ✅ **已落地**：`.github/workflows/quality-gate.yml` + **Repository Ruleset** 把三个 job 设为 required status check（strict）+ 要求 1 个 approve。⚠️ owner 设了 bypass（见下节） |
| ④ 覆盖率阈值 | [JaCoCo `check` goal](https://www.jacoco.org/jacoco/trunk/doc/checks.html) 的 bundle / package 级 rule；2026 年的趋势是 **diff / new-code 门禁**（只对新增代码要求覆盖率）而不是仓库绝对值 | [JaCoCo checks](https://www.jacoco.org/jacoco/trunk/doc/checks.html) | ✅ **绝对值 0.77 + 增量 0.80 两道都上了** —— 绝对值会被存量代码稀释，实测放行过 7 行未覆盖的新代码，增量门禁拦住了 |
| ⑤ 变异测试 | [PIT](https://pitest.org/) ；2026 年的分档做法：**核心模块硬门禁 + 其余模块只出报告** | [pitest.org](https://pitest.org/) | ⚠️ 我们目前 `mutationThreshold=0`，**全部只出报告**，连核心模块都还没硬门禁 |
| ⑥ 人工验收 | Anthropic 的 **verify skill**（让 agent 用真实运行证据而不是自我声明来验收）；E2E 优先；Playwright MCP 做浏览器实测 | [Claude Code best practices](https://code.claude.com/docs/en/best-practices) | ✅ 照抄思路：验收证据必须来自**真实执行结果**（`scripts/verify.sh` 的退出码、浏览器实测截图），不接受 agent 的口头声明 |
| ⑦ 安全扫描 | Semgrep（SAST）+ OWASP Dependency-Check / Trivy（SCA）+ Gitleaks（密钥泄露）；Veracode 数据显示 AI 生成代码安全测试失败率 **45%** | [Semgrep](https://semgrep.dev/)、[Dependency-Check](https://owasp.org/www-project-dependency-check/)、[Gitleaks](https://gitleaks.io/)、[Veracode 2025 GenAI 报告](https://www.veracode.com/blog/genai-code-security-report) | ✅ **已落地**：`scripts/security-scan.sh` + CI 独立 job；工具缺失时优雅跳过，CI 里用 `--strict` 保证工具一定装上 |

### 关于③的一句话总结

> **本地 hook 是给人用的，CI required check 才是给 agent 用的。**
> agent 有动机也有能力绕过本地 hook（`--no-verify`、改 hook 本身），
> 所以只要门禁的最终裁决还在开发者本机上，它就**不是门禁，是建议**。
> 本仓库现在两样都有：本地 pre-push hook 给人用，
> `.github/workflows/quality-gate.yml` 的三个 job 给 agent 用
> （跑的是**同一份** `scripts/quality-gate.sh`，逻辑只有一份，不会漂移）。
> 裁决权已经交出去了：三个 job 都是 **required status check**（见下面「远端门禁怎么配的」）。

---

## 远端门禁怎么配的（可复现）

★ 用 **Repository Ruleset** 而不是老的 classic branch protection ——
classic 没有 bypass actor 功能，owner 无法直推；Ruleset 才有。

```bash
gh api repos/<owner>/<repo>/rulesets --method POST --input - <<'EOF'
{
  "name": "main-quality-gate",
  "target": "branch",
  "enforcement": "active",
  "bypass_actors": [
    { "actor_id": 5, "actor_type": "RepositoryRole", "bypass_mode": "always" }
  ],
  "conditions": { "ref_name": { "include": ["refs/heads/main"], "exclude": [] } },
  "rules": [
    {
      "type": "required_status_checks",
      "parameters": {
        "required_status_checks": [
          { "context": "后端门禁（测试 + 契约 + 覆盖率）" },
          { "context": "前端门禁（单元测试 + 类型检查）" },
          { "context": "安全扫描（SAST + 依赖 CVE + 密钥）" }
        ],
        "strict_required_status_checks_policy": true,
        "do_not_enforce_on_create": true
      }
    },
    {
      "type": "pull_request",
      "parameters": {
        "allowed_merge_methods": ["merge", "squash", "rebase"],
        "dismiss_stale_reviews_on_push": true,
        "require_code_owner_review": false,
        "require_last_push_approval": false,
        "required_approving_review_count": 1,
        "required_review_thread_resolution": false
      }
    }
  ]
}
EOF
```

### ★ 踩过的坑（字段名和 API 行为）

| 坑 | 现象 | 真相 |
|---|---|---|
| `strict_required_status_checks` | 报 `Invalid property /rules/0: data matches no possible input` | 正确字段名是 **`strict_required_status_checks_policy`**（多了 `_policy`），而且**必填** |
| pull_request rule | 同样的报错 | `parameters` 里 **5 个字段全必填**：`dismiss_stale_reviews_on_push`、`require_code_owner_review`、`require_last_push_approval`、`required_approving_review_count`、**`required_review_thread_resolution`** —— 漏一个就整条 rule 不合法 |
| rule 不带 `parameters` | 不报错，但 rule 被**静默忽略**（`rules: []`） | 看着"建成功了"，其实规则没生效 —— 要看返回的 rules 数组 |
| `bypass_actors` 用 `Integration` 类型 | `Actor integration must be part of the ruleset source or owner organization` | 个人账号仓库**不能用** Integration 类型，要用 `RepositoryRole` + `actor_id: 5`（admin） |
| classic protection 与 ruleset 并存 | owner 有 bypass 但直推仍被拒 | 两条规则**取交集**，classic 会拦。**要删掉 classic**：`DELETE /branches/main/protection` |

### ★ 这套配置的信任假设（重要）

owner 被设为 `bypass_mode: always` —— **owner 能绕过全部规则直推 main**，
包括不跑 CI、不做 review。

- **好处**：owner（或用 owner 凭据的 agent）日常改代码不用开 PR，快速迭代
- **代价**：**只要 agent 拿到了 owner 的凭据，整条③就形同虚设**
  —— 它可以直推一个 CI 没跑过的 commit
- **怎么收紧**（如果哪天不接受这个假设）：
  把 `bypass_actors` 删掉，owner 也必须走 PR；
  或者把 bypass 限定给某个具体的 GitHub App（`actor_type: "Integration"` + 该 App 的 id），
  而不是给整个 admin 角色

★ 换句话说：**这个仓库的门禁强度，取决于凭据的归属**。
  把 owner 的 token 给 agent 图方便，就等于把 bypass 也一起给了。
  想让门禁真的挡 agent，就用**权限更小的独立账号/App** 跑 agent，
  让 owner 自己保留直推能力。

---

## AI 写代码的缺陷数据

为什么要对 AI 写的代码**比人写的更严** —— 下面是可查证的数据。

| 数据 | 数字 | 来源 |
|---|---|---|
| AI 生成代码安全测试失败率 | **45%**（80 个任务 × 100+ 模型，Java 71.5%、C# 45%、JS 43%、Python 38%；CWE-80 XSS 高达 **86.47%**） | [Veracode 2025 GenAI Code Security Report](https://www.veracode.com/blog/genai-code-security-report) ｜ [新闻稿](https://www.veracode.com/press-release/ai-generated-code-poses-major-security-risks-in-nearly-half-of-all-development-tasks-veracode-research-reveals) |
| AI PR vs 人工 PR 问题密度 | **1.7×**（10.83 vs 6.45 issues/PR，470 个真实 PR）；严重 **1.4×**；安全类 **1.57×**；**XSS 高达 2.74×** | [CodeRabbit《State of AI vs Human Code Generation》](https://www.coderabbit.ai/blog/state-of-ai-vs-human-code-generation-report) |
| 「测试通过」但实际是错的 patch | 约 **11%**（≈ 1/9）：7.8% 其实连完整开发者测试套件都过不了；29.6% 与人工修复**行为不同**；这些缺陷**跑全部测试也发现不了**（82.7%） | [arXiv:2503.15223](https://arxiv.org/abs/2503.15223)（ICSE 2026） |
| 依赖幻觉（slopsquatting） | AI 推荐的包 **19.7% 不存在**（开源模型 21.7%、商用模型 5.2%）→ 攻击者抢注同名包 | [arXiv:2406.10279](https://arxiv.org/abs/2406.10279)（USENIX Security 2025） |
| AI code review 精度 | 最好 F1 ~65%；CR-Bench 上 single-shot agent **precision 仅 3.56%**（GPT-5.2，recall 27.01%） | [arXiv:2603.11078](https://arxiv.org/abs/2603.11078) |
| agent 自写测试对修复成功率的影响 | **无统计显著影响**（多数 agent 的「测试」是 print 而非断言；要求多写/少写测试都不显著改变解决率） | [arXiv:2602.07900](https://arxiv.org/abs/2602.07900) |

**两条必须一起读的结论：**

1. **⚠️ 关于 3.56% 的口径**：CR-Bench 的 precision 分母是「模型发出的评论条数」，
   不是「人类标注的缺陷数」—— 它衡量的是「评论里有多少条命中了真 bug」，
   **不等于「误报率是 96.44%」**。论文自己的噪声指标是 SNR（single-shot 5.11）。
   引用时别把它简化成误报率。
2. **⚠️ 反向证据也要写**：最后一行说明 —— **agent 自写测试对「修复成功率」没有统计显著影响**。
   这不代表测试没用，而是说明**测试分离的价值在「防篡改 / 防自证」，不在「提分」**。
   闸门① 的作用是让「实现是否正确」由**独立的一方**回答，而不是由写实现的一方自证。

> 📌 **引用前请自行核对**：本节所有链接在写作时已尝试核对；
> 其中 `2602.07900`、`2603.11078` 等 2026 年的 arXiv 编号较新，
> 部分抓取工具无法直连原文，**落到正式文档前请人工打开原链接确认一遍**，
> 不要把它们当权威直接引。

---

## 已知盲区（诚实清单）

这套机制不是完美的。以下是**现在就知道、但还没解决**的问题：

### 盲区 1：AI review 本身不可靠 —— 所以本体系刻意不用 LLM 当裁判

- **会附和（false consensus）**：评审模型倾向于认可已经「看起来不错」的方案；
  有研究显示，**只有当分歧必须显式且有证据支撑时**，reviewer+critic 双角色设计才不塌成附和
  （[arXiv:2608.18167](https://arxiv.org/abs/2608.18167) · 引用前请自行核对）
- **会 rubber-stamping**：GitHub 的受控实验（243 名开发者、202 份提交、1293 次盲审）显示，
  评审者**批准 Copilot 写的代码的概率高 5%**（p=0.014）
  （[GitHub Blog](https://github.blog/news-insights/research/does-github-copilot-improve-code-quality-heres-what-the-data-says/)）
  ⚠️ 这是厂商自己的研究，结论应视为「存在橡皮图章倾向」的信号，而非精确效应量
- **自评偏差**：模型评自己写的补丁时，正确性 AUROC 会从 0.99 掉到 0.89
  （[arXiv:2603.04582](https://arxiv.org/abs/2603.04582) · 引用前请自行核对）

> **因此本体系的设计取舍是：只让 LLM 写实现和写测试，裁判一律交给机器。**
> 覆盖率是 JaCoCo 算的，契约一致性是脚本比对的，测试通过与否是测试框架判的，
> 人工验收是人看的 —— **没有一处让 LLM 判断「这段代码好不好」**。

### 盲区 2：变异测试只有「核心档」是硬门禁，全量档仍只出报告

核心档（3 个 service）**已经是硬门禁**（CI 里跑，存活变异数 > 12 就红），
但**其余 10 个 service 仍然只出报告** —— 全量实测它们的变异分数是：

- `SessionBootstrapService` **0%**、`DirectAuthService` **0%**、`AuditRequestContext` **0%**
- `CaptchaService` 27.1%、`AuthMethodCatalog` 29.4%、`NamespacePortalCommandAppService` 35.1%

**这意味着：这几个类的测试基本没在断言行为**（跑了但没验），或者根本没走到那些分支
（103 个 NO_COVERAGE，占全量 27%）。

★ 要把它们也升格为硬门禁，**得先补测试** —— 不是调阈值能解决的。
  调高阈值只会让 CI 一直红。正确顺序是：补测试 → 分数上来 → 再纳入核心档。

（上面是新的分档说明；下面是旧的全量档配置细节，保留供参考。）

### 盲区 7：契约「和代码一致」不等于「对客户端安全」

已补上 `scripts/contract-breaking-check.sh`（oasdiff）——
删接口、把必填字段改成可选、改字段类型，契约和代码都一致，但客户端会崩。

★ 顺带修掉一个更严重的问题：修这一项时发现**契约本身是坏的** ——
有 10 个悬空 `$ref`（指向不存在的 schema），
意味着 Swagger UI / oasdiff / 代码生成器**全都加载不了这份契约**。
四个根因都在生成器里（枚举没处理、一个文件多个 record 只取第一个、
只扫 2 个目录、全限定名注解被误解析），已全部修掉，
并加了「所有 `$ref` 都能解析」的自洽性测试守住。

### 盲区 3：安全扫描（⑦）只覆盖了「会红」的部分，不是完整的安全保证

`scripts/security-scan.sh` 接了 Semgrep（SAST）+ Dependency-Check/Trivy（依赖 CVE）
+ Gitleaks（密钥），但仍有缺口：

- **依赖扫描只覆盖已知 CVE**，挡不住**依赖幻觉**（slopsquatting）——
  AI 推荐的包名本身就不存在于公共仓库，扫不出来。
- **SAST 是规则匹配，不是语义分析**。规则没覆盖的漏洞模式它就看不见。
- **Gitleaks 只扫 git 历史与工作区**，扫不到运行时才生成的凭据。
- 依赖扫描器首次运行要下漏洞库（NVD 库很大），CI 上已缓存，
  但离线环境仍跑不了。

### 盲区 4：owner 的 bypass 让③存在一个「信任假设」

远端 required status check 已经配好了（见「远端门禁怎么配的」），
**但 owner 被设为 `bypass_mode: always`** —— owner 能绕过全部规则直推 main。

后果很直接：**只要 agent 拿的是 owner 的凭据，整条③就形同虚设** ——
它可以直推一个 CI 没跑过的 commit。这不是配置疏漏，是有意的取舍
（owner 日常改代码不必开 PR）。

要让门禁真的挡 agent，得用**权限更小的独立账号 / GitHub App** 跑 agent，
把 owner 的直推能力留在自己手里。详见上面「远端门禁怎么配的」末尾的信任假设一节。

另外 `git push --no-verify` 可以绕过**本地**那条，
**包括绕过被改掉的测试**（虽然护栏①会先挡一步，但那是 Claude Code 层面的，
不是仓库层面的强制）。

### 盲区 5：护栏只挡 Edit/Write 类工具，挡不住 Bash 改文件

`scripts/guard-protected-paths.sh` 拦的是 `Edit|Write|MultiEdit|NotebookEdit`。
agent 仍可以用 `Bash` 的 `sed`/`rm`/`cat >` 去改测试文件。
真要把这条也堵死，需要在 Bash 层做命令解析（易脆）或加文件权限位（chmod a-w）——
两者都还没做。**目前护栏的作用是「挡住顺手改」，不是「物理不可能」。**

### 盲区 6：本地 pre-push hook 未强制安装

`.githooks/pre-push` 存在于仓库里，但 `core.hooksPath` 需要手动设置一次。
没设置的人推送时**根本不会跑门禁**。

---

## 新人/新 AI 接手时先读什么

1. `backend/AGENTS.md` —— 后端的架构、命名约定、**14 条硬约束**（都是踩过坑才知道的）
2. `docs/extend.md` —— 怎么加一个业务模块
3. 本文件 —— 质量门禁怎么用

> 给 AI 的一句话：**你能写实现、能写测试，但你改不了测试、门禁脚本、契约本体和阈值配置**
> （`.claude/settings.json` 的 `PreToolUse` 护栏）。需要改它们，请让用户手工改。
