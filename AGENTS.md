# ERP 模板 —— AGENTS.md

> **基础设施 + 前端公用组件 + 一键部署 + 质量门禁。业务功能不内置，按需开发。**
>
> 这是**总入口**。详细的约定在子目录里，改对应部分前**必须先读**（见下表）——
> 那里有完整的硬约束清单、踩过的坑和可复制代码。

## 一、动手前必读

| 你要改什么 | 必读 |
|---|---|
| 后端（Controller / Service / 实体 / 迁移 / 鉴权） | **[backend/AGENTS.md](backend/AGENTS.md)** —— 14 条硬约束 + 13 个踩过的坑 |
| 前端（页面 / 组件 / store / 路由 / 权限） | **[frontend/AGENTS.md](frontend/AGENTS.md)** —— 前端约定 + 坑 |
| 新建一个业务模块（从零到能跑） | **[docs/extend.md](docs/extend.md)** —— 步骤、文件位置、菜单与权限码 SQL、契约 |
| 部署 / HTTPS / 备份恢复 | **[docs/deploy.md](docs/deploy.md)** |
| 门禁为什么这么设、阈值怎么调 | **[docs/quality-gate.md](docs/quality-gate.md)** |

★ **子目录的 AGENTS.md 不会被自动加载**（Claude Code 只从 cwd 向上找），
所以「改哪部分就读哪份」是纪律，不是机制会替你做的事。

---

## 二、不可协商的硬约束（违反会直接出事）

### 后端

1. **已执行过的 Flyway 迁移文件，一个字都不能改** —— 改了就 checksum mismatch，
   **容器直接起不来**。要改就追加新迁移（下一个版本号是 `V80`）。
2. **迁移版本号必须连续**，不能跳号（`FlywayMigrationGuardrailTest` 会拦）。
3. **改了后端接口 → 必须重新生成契约**：`python3 scripts/gen-contract.py`。
   契约测试做**双向比对**（契约有代码没有 / 代码有契约没有，都失败），不重新生成一定挂。
4. **`RouteSecurityPolicyRegistry` 的规则顺序敏感** —— 新规则必须排在
   `/api/v1/admin/**` 这类通配规则**之前**，否则会被抢先匹配。
5. **鉴权是 Spring Session + Cookie，浏览器登录没有 token** —— 别自己加 token 逻辑。
6. **分页后端 0 基、前端 `el-pagination` 1 基** —— 用 `toPageParams()` 换算，别手写 `page - 1`。
7. **金额用 `BigDecimal`，在领域层算** —— 不要在 SQL 里算。
8. **状态流转写在领域服务里** —— Controller 只做参数校验和响应封装。
9. **domain 层不依赖 infra** —— 端口接口放 domain，实现放 infra。

### 前端

10. **是 Pinia，不是 Vuex**（Vuex 已全部移除）。
11. **`v-permissions` 必须在 `main.ts` 里 `app.use(permissions)`** —— 没注册的话
    按钮不会按权限码隐藏，权限形同虚设。
12. **`hidden` 要放路由对象的顶层，不能放 `meta` 里** —— 侧边栏读的是 `item.hidden`。
    放 `meta` 里菜单照样显示。
13. **4xx 一律不重试** —— 只有 5xx 和网络错误才重试；登录接口一次都不重试。
14. **密码校验必须与后端 `PasswordPolicyValidator` 完全一致**（≥8 位 + ≥3 种字符类型），
    两边不一致会出现「前端过了后端拒」。
15. **动态组件加载用 `import.meta.glob`** —— 变量式动态 import Vite 无法静态分析。

### 通用

16. **别用 `pickBy` 过滤请求参数** —— 它会把 `0` 和 `false` 一起丢掉（`status=0` 的筛选条件就没了）。
17. **生产代码禁用 `LocalDateTime.now()`** —— 用 `Instant` + 注入的 `Clock`
    （`BackendTimeGuardrailTest` 会拦）。
18. **首次启动创建的账号（管理员等）不会被覆盖** —— 改配置对已有的库不生效。

---

## 三、常用命令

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

---

## 四、端口

| | 端口 |
|---|---|
| 前端 dev | **9527** |
| 后端 dev | **8090** |
| 容器编排对外 | `deploy/.env` 的 `WEB_PORT` / `API_PORT` |

改端口要同步四处：`application.yml` 的 `server.port`、`frontend/src/config/setting.config.js` 的
`devPort`、`frontend/vite.config.ts` 的代理目标、compose 与 K8s 编排里的映射。

---

## 五、这个仓库不提供什么

**业务模块**（订单 / 客户 / 商品 / 库存 / 应收应付 / 报表…）一个都不内置，
**代码生成器**也没有，**单据 / 审批流 / 主数据引擎**也没有——
那些是业务形态，不该由脚手架替你决定。

字典 / 参数 / 公告 / 部门 / 岗位这些基础模块同样没有，需要的话按
[docs/extend.md](docs/extend.md) 的流程自己建。

★ 引用**不存在的类**是这里最常见的错误 —— 动手前先 grep 确认类真的存在。
