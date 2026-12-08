# 质量门禁 —— 靠机制，不靠自觉

> **目标不是「零 bug」，而是「bug 不上线」。**
> 测试能提高发现率，但消灭不了所有缺陷。所以这里的思路是：
> **每一道闸门都是机器可判定或有人签字的，不依赖开发者/AI 自己判断「差不多了」。**

---

## 六道闸门

| # | 闸门 | 落地方式 | 状态 |
|---|---|---|---|
| ① | **测试分离** | 写实现的 agent 与写测试的 agent **分开**。测试只依据「契约 + 需求」，不看实现思路 | ✅ 已实践 |
| ② | **契约先行** | `contracts/openapi.yaml` 是前端/后端/测试三方共用的**唯一事实来源**，由 `scripts/gen-contract.py` 从代码生成 | ✅ 已落地 |
| ③ | **CI 门禁** | `scripts/quality-gate.sh` + **git pre-push hook**（推送前自动跑） | ✅ 已落地 |
| ④ | **覆盖率阈值** | JaCoCo，低于阈值 → `BUILD FAILURE` | ✅ 已落地 |
| ⑤ | **变异测试** | PIT，把代码故意改坏看测试能不能发现 | ✅ 配置就绪（只出报告） |
| ⑥ | **人工验收** | `scripts/verify.sh`（接口冒烟）+ 浏览器逐页实测 + 部署后自检 | ✅ 已落地 |

---

## 怎么用

```bash
# 全量门禁（后端 + 前端 + 覆盖率）
bash scripts/quality-gate.sh

# 快速版（跳过慢的覆盖率）
bash scripts/quality-gate.sh --fast

# 只跑后端 / 前端
bash scripts/quality-gate.sh --backend
bash scripts/quality-gate.sh --frontend
```

**推送时自动跑**：仓库装了 `pre-push` hook（`.githooks/pre-push`），
门禁不过就推不上去。确实需要跳过时用 `git push --no-verify`。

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

### ⑤ 变异测试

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

---

## 这套机制实际抓到了什么

不是纸上谈兵 —— 本轮门禁自己发现的问题：

| 发现方式 | 问题 |
|---|---|
| 契约测试 | 类级 `@RequestMapping` 是**数组**（多基路径 `/api/v1` + `/api/web`），手写/单值解析会漏掉一半接口 |
| 契约测试 | 契约引用了不存在的 schema（`ConfirmMergeRequest` 是**定义在 Controller 内部**的 record） |
| 契约测试 | 文件下载接口被误当成 JSON 响应（实际是 `InputStreamResource`） |
| 契约测试 | SSE 接口被误当成 JSON 响应 |
| 类型检查 | 前端 87 个类型错误 —— 之前「TypeScript 改造」**只改了文件后缀、根本没装类型检查工具链** |
| 覆盖率 | erp-app 80.00%（真实基线，而不是拍脑袋定阈值） |
| 前端测试 | `rowsToObjects` 的注释与行为不符（说「含表头行」但实际不含） |

---

## 新人/新 AI 接手时先读什么

1. `backend/AGENTS.md` —— 后端的架构、命名约定、**14 条硬约束**（都是踩过坑才知道的）
2. `docs/extend.md` —— 怎么加一个业务模块
3. 本文件 —— 质量门禁怎么用
