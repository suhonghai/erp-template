# ERP 模板 —— AGENTS.md

> **基础设施 + 前端公用组件 + 一键部署 + 质量门禁。业务功能不内置，按需开发。**
>
> 这是**总入口**。改代码前**必须先读**对应的那份（见下表）——
> 那里才有完整的硬约束正文、踩过的坑和可复制代码。

## 一、动手前必读

| 你要改什么 | 必读 |
|---|---|
| 后端（Controller / Service / 实体 / 迁移 / 鉴权） | **[backend/AGENTS.md](backend/AGENTS.md)** |
| 前端（页面 / 组件 / store / 路由 / 权限） | **[frontend/AGENTS.md](frontend/AGENTS.md)** |
| 从零建一个业务模块（步骤、文件位置、菜单与权限码 SQL） | **[docs/extend.md](docs/extend.md)** |
| 新页面要手机 / 平板 / PC 都能用 | **[docs/responsive.md](docs/responsive.md)** —— 写法建议（含实测数据，**不是门禁**） |
| 部署 / HTTPS / 备份恢复 | **[docs/deploy.md](docs/deploy.md)** |
| 门禁为什么这么设、阈值怎么调 | **[docs/quality-gate.md](docs/quality-gate.md)** |

★ **子目录的 AGENTS.md 不会被自动加载**（Claude Code 只从 cwd 向上找），
所以「改哪部分就读哪份」是纪律，不是机制会替你做的事。

---

## 二、跨前后端必须对齐的 6 条

这几条**两边都会踩**，所以放总入口；展开说明在子目录那份里。

1. **改了后端接口 → 立刻 `python3 scripts/gen-contract.py` 重新生成契约**。
   契约是前后端唯一的真相来源，契约测试做**双向比对**（契约有代码没有 / 代码有契约没有，都失败）。
2. **分页基号不同**：后端 `PageRequest.of(page, size)` 是 **0 基**，前端 `el-pagination` 是 **1 基**
   —— 换算只走 `toPageParams()`，两边别各写一套。
3. **菜单是后端驱动的**：前端路由 = `GET /api/v1/auth/menu` 的菜单树转换来的。
   加了前端页面但没在 `sys_menu` 插记录 → 侧边栏没有入口。
4. **响应包统一 `{code, msg, data, timestamp, requestId}`** —— 成功看 `code` 字段，不是 HTTP 200。
5. **权限码由 `GET /api/v1/auth/me` 的 `permissions` 下发**，前端按 `meta.permissions` / `v-permissions` 消费。
6. **端口**：前端 dev **9527**，后端 dev **8090**。改端口要同步四处：
   `application.yml` 的 `server.port`、`setting.config.js` 的 `devPort`、
   `vite.config.ts` 的代理目标、compose 与 K8s 编排里的映射。

---

## 三、后端硬约束清单（★ 正文见 [backend/AGENTS.md](backend/AGENTS.md) 第五节）

子目录那份列了 **14 条**，这里摘最容易踩的 **10 条**供你对照 ——
**细节、原因和正确写法看子目录那份**：

1. 已执行的 **Flyway 迁移内容一个字都不能改** → 改了就 checksum mismatch，**容器直接起不来**。
   （**文件名可以改**，但已部署的库要跑一次 `flyway repair` 更新 description，且改完要 `mvn clean`。）
   当前迁移为 V1 基线 + V2 种子 + V3 首页合并 + V4 用户名/邮箱唯一约束 + V5 凭证 user_id 唯一约束 + V6 角色菜单授权，下一个版本号 `V7`。
2. **迁移版本号必须连续**，不能跳号。
3. domain 端口的 **`save` 不能声明 `void`** → 两个父接口签名冲突，编译不过。
4. **`@Modifying` 批量删除的返回类型只能是 `void` / `int` / `Integer`**，不能写 `long`。
5. **状态流转写在领域服务里**，Controller 只做参数校验和响应封装。
6. **金额用 `BigDecimal`，在领域层算**，不要在 SQL 里算。
7. **`RouteSecurityPolicyRegistry` 规则顺序敏感** —— 具体规则必须排在 `/api/v1/admin/**` 之前；通配写 `/**`，**不写 `{/**}`**（那样会静默失效）。
8. **domain 层不依赖 infra** —— 端口接口放 domain，实现放 infra。
9. **生产代码禁用 `LocalDateTime.now()`** —— 用 `Instant` + 注入的 `Clock`。
10. **首次启动创建的账号不会被覆盖** —— 改配置对已有的库不生效。

## 四、前端硬约束清单（★ 正文见 [frontend/AGENTS.md](frontend/AGENTS.md)）

1. **状态管理用 Pinia**；`main.ts` 里必须先 `app.use(createPinia())` 再 `app.use(router)`。
2. **`v-permissions` 必须在 `main.ts` 里 `app.use(permissions)`** —— 没注册则全项目按钮权限失效。
3. **`hidden` 要放路由对象顶层，不能放 `meta` 里** —— 侧边栏读的是 `item.hidden`。
4. **4xx 一律不重试** —— 只有 5xx 和网络错误才重试；登录接口一次都不重试。
5. **密码校验必须与后端 `PasswordPolicyValidator` 完全一致**（≥8 位 + ≥3 种字符类型），两边不一致会出现「前端过了后端拒」。
6. **动态组件加载用 `import.meta.glob`** —— 变量式动态 import Vite 无法静态分析。
7. **别用 `pickBy` 过滤请求参数** —— 它会把 `0` 和 `false` 一起丢掉（`status=0` 的筛选条件就没了）。
8. **别用 `@ts-ignore` / `as any` 绕过类型问题**。

---

## 五、常用命令

```bash
# 质量门禁（提交前会自动跑，CI 上跑的是同一份脚本）
bash scripts/quality-gate.sh            # 全量
bash scripts/quality-gate.sh --fast     # 跳过慢的覆盖率
bash scripts/quality-gate.sh --backend  # 只跑后端
bash scripts/quality-gate.sh --frontend # 只跑前端
bash scripts/quality-gate.sh --security # 只跑安全扫描

# 改了后端接口之后
python3 scripts/gen-contract.py        # 重新生成契约（必做）
bash scripts/contract-check.sh         # 漂移检查 + 契约测试

# 测试
cd backend && ./mvnw -q test                      # 后端全量
cd frontend && pnpm test && pnpm exec vue-tsc --noEmit   # 前端测试 + 类型检查

# 人工验收（门禁覆盖不了）
bash scripts/verify.sh               # 编译/测试/迁移/关键表/接口冒烟/前端构建
```

★ **门禁只管机器能判定的**。改完接口后至少自己确认：
新页面能打开、菜单能进、按钮权限按 `permissionCode` 生效、翻页与查询结果正确。

★ **并行改代码时，验证只在最后统一跑一次。**
同时派多个 agent 改不同文件时，**不要让每个 agent 都跑 `pnpm build` / `vue-tsc` / `pnpm test`**：
那既是重复劳动，并发 `pnpm build` 还会互相踩同一个 `dist/` 目录。
正确分工是：**每个 agent 只做自己那块的目检**（截图后打开图片看、验证具体行为），
**主会话在所有 agent 收工后统一跑一遍全套**（前端 `pnpm exec vue-tsc --noEmit && pnpm test && pnpm build`，
后端 `./mvnw -q test`），全绿再汇报。

---

## 六、这个仓库不提供什么

**业务模块**（订单 / 客户 / 商品 / 库存 / 应收应付 / 报表…）一个都不内置，
**代码生成器**也没有，**单据 / 审批流 / 主数据引擎**也没有——
那些是业务形态，不该由脚手架替你决定。

字典 / 参数 / 公告 / 部门 / 岗位这些基础模块同样没有，需要的话按
[docs/extend.md](docs/extend.md) 的流程自己建。

★ 引用**不存在的类**是这里最常见的错误 —— 动手前先 grep 确认类真的存在。
