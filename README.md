# ERP 模板（erp-template）

> **基础设施 + 前端公用组件 + 一键部署（含 HTTPS）+ 质量门禁。**
> clone 下来、改个 `.env`、`docker compose` 起起来就能用。
> **业务功能不内置** —— 用你自己的 AI 按这个框架增量开发。

```bash
git clone <repo> my-erp && cd my-erp
cp deploy/.env.release.example deploy/.env       # 改掉所有 replace-me
sh deploy/validate-release-config.sh deploy/.env  # 启动前校验（拒绝占位值）
docker compose --env-file deploy/.env -f deploy/docker-compose.release.yml up -d
# 打开 http://localhost → 用 .env 里的管理员账号登录 → 看到欢迎页
```

> ★ **用 HTTP 调试时，`deploy/.env` 里的 `SESSION_COOKIE_SECURE` 必须保持 `false`**。
> 设成 `true` 的话，浏览器收到带 `Secure` 的会话 cookie 后在 HTTP 下**不会回传**，
> 表现是「登录接口返回 200，但页面立刻被踢回登录页」—— 很难查。
> 真正上了 HTTPS 之后再改成 `true`（见 [docs/deploy.md](docs/deploy.md)）。

---

## 本地开发

```bash
# ① 起依赖服务（postgres + redis + minio，端口 5432 / 6379 / 9000）
cd backend && make dev

# ② 起后端（local profile，端口 8090）
cd backend && make dev-server        # 另开一个终端

# ③ 起前端（端口 9527）
cd frontend && pnpm install && pnpm dev
```

打开 **http://localhost:9527**。

| | 端口 | 配在哪 |
|---|---|---|
| 前端 dev | **9527** | `frontend/src/config/setting.config.js` 的 `devPort` |
| 后端 dev | **8090** | `backend/erp-app/.../application.yml` 的 `server.port` |
| 前端 → 后端代理 | 9527 → 8090 | `frontend/vite.config.ts` 的 `proxy`（可用 `ERP_API_BASE_URL` 覆盖） |

★ **8080 和 5173 是平台项目占用的端口，本项目一律不碰** ——
  后端 dev 端口也不要用 Spring 默认的 8080，要改 `application.yml` 的 `server.port`
  （容器编排 `deploy/docker-compose.release.yml` 与 K8s 编排里的端口也要跟着改）。

★ **local profile 的默认数据库密码是 `erp_dev`**，与 `deploy/docker-compose.dev.yml`
  里的 postgres 密码**配套**。别把 release 模式的 `deploy/.env` 和 local profile 混用
  （两者的密码不同）。

---

## ★ 这个项目做什么、不做什么

**做**（clone 即得，不用再搭）

| | |
|---|---|
| **后端骨架** | Spring Boot 3 七模块分层、PostgreSQL 16 + Flyway 迁移、Redis 会话、RBAC 权限、审计日志、通知、附件存储、多租户命名空间 |
| **前端骨架** | Vue 3.5 + Element Plus + Pinia 4 + TypeScript、登录/注册/验证码/个人中心、用户/角色/菜单管理、**后端驱动的菜单与路由** |
| **前端公用组件** | CRUD 表格、查询表单、树选择、文件上传、Excel 导入导出、富文本编辑器（见下） |
| **一键部署** | Docker Compose（前后端 + PG + Redis）、宿主机 Nginx 反代、**HTTPS 证书申请与自动续期**、K8s 编排、Prometheus 监控 |
| **质量门禁** | 七道机器可判定的闸门：测试分离 / 契约先行 / CI 门禁 / 覆盖率阈值 / 变异测试 / 人工验收 / **安全扫描**（见 [docs/quality-gate.md](docs/quality-gate.md)） |

**不做**

- ❌ **业务模块**（订单 / 客户 / 商品 / 库存 / 应收应付 / 报表…）—— 一个都不内置
- ❌ **代码生成器** —— 不用表单定义生成 CRUD 骨架
- ❌ **单据引擎 / 审批流引擎 / 主数据引擎** —— 那些是业务形态，不该由脚手架替你决定
- ❌ 上游示例页面（`views/examples/`）—— 已删除，避免 AI 照抄假数据逻辑

> **为什么删**：模板的价值是「稳定的框架 + 可信的质量保障」，不是「一堆半成品的业务」。
> 留着示例页和示例模块，AI 很容易照抄其中过时的写法。
> 业务怎么做，是你的 AI 读懂这个框架后该干的事 —— 怎么读、读哪些，见 **[docs/extend.md](docs/extend.md)**。

---

## 技术栈

| | |
|---|---|
| **前端** | Vue **3.5** + Element Plus **2.14** + Vite **7** + **Pinia 4** + TypeScript 5.6 + vue-router 5 |
| **前端测试** | Vitest 5 + @vue/test-utils + jsdom |
| **后端** | Spring Boot **3.2.3** + Java **21** + Maven 多模块（**7 个**） |
| **持久化** | PostgreSQL **16** + JPA（`ddl-auto=validate`）+ **Flyway** |
| **缓存/会话** | Redis **7** + Redisson；`spring-session-data-redis`（会话存 Redis） |
| **鉴权** | **Spring Session + Cookie（浏览器登录没有 token）**；RBAC + 路由安全策略注册表 |
| **接口文档** | springdoc-openapi（`/v3/api-docs`、`/swagger-ui`）；**契约文件自动生成**，见质量门禁 |
| **部署** | 裸机 Docker Compose + **宿主机 Nginx** + **容器化 certbot**（webroot 模式，证书落宿主机） |

---

## 目录结构

```
erp-template/
├── frontend/                   Vue3 前端
│   ├── src/views/index/        ★ 欢迎页（登录后你看到的页面）
│   ├── src/views/login/        登录页（含图形验证码）
│   ├── src/views/profile/      个人中心（入口在右上角头像下拉）
│   ├── src/views/system/       系统管理：用户 / 角色 / 菜单
│   ├── src/layouts/            侧边栏 / 顶栏（含主题切换）/ 多标签页
│   ├── src/components/erp/     ★ 前端公用组件（见下表）
│   ├── src/api/                接口封装（/api 前缀，同源）
│   ├── src/stores/             Pinia（user / settings / tabsBar / routes…）
│   └── src/utils/request.ts    axios 封装（Session Cookie / 多成功码 / 401 跳登录）
├── backend/                    Spring Boot 后端（七模块）
│   ├── erp-app/                Web 层：Controller / 业务 Service / 配置
│   ├── erp-domain/             领域层：实体 / 领域服务 / 端口
│   ├── erp-auth/               鉴权：Session / RBAC / API Token / OAuth
│   ├── erp-infra/              基础设施实现
│   ├── erp-search/             检索骨架（**暂无对外端点**）
│   ├── erp-storage/            附件存储（本地 / S3）
│   └── erp-notification/       通知与站内消息
├── contracts/openapi.yaml      ★ 接口契约（**自动生成**，三方共用的唯一事实来源）
├── deploy/
│   ├── docker-compose.release.yml  生产编排（后端+前端+PG+Redis）
│   ├── .env.release.example        全部配置项模板
│   ├── nginx.conf.template         反代模板（容器内 nginx）
│   ├── certbot/                    ★ HTTPS 证书申请与自动续期
│   ├── k8s/                        Kustomize 部署（可选）
│   └── monitoring/                 Prometheus + Grafana
├── scripts/                    部署 / 备份 / 恢复 / 质量门禁脚本
├── docs/
│   ├── extend.md               ★★ 二次开发指南 —— **AI 动手前先读这个**
│   ├── deploy.md               裸机部署指南（含 HTTPS）
│   ├── quality-gate.md         七道闸门怎么用
│   └── rich-text.md            富文本组件用法
└── backend/AGENTS.md           ★ 后端 AI 指南（硬约束 + 踩过的坑）
```

---

## 前端公用组件

`frontend/src/components/erp/` —— 开发业务页面直接用，别自己再造一遍。

| 组件 | 能力 | 关键 props |
|---|---|---|
| `CrudTable` | 表格 + 分页 + 加载态 + 多选 + 树形行 | `columns` / `data` / `total` / `page`+`size`(v-model) / `loading` / `rowKey` / `selection` / `treeProps` / `edit-permission` / `delete-permission`；插槽 `col-{prop}` |
| `SearchForm` | 查询表单区（自己不取数） | `fields` / `modelValue`(v-model) / `inline` / `loading`；发 `search` 事件；`type` ∈ input/select/date/daterange/tree |
| `TreeSelect` | `el-tree-select` 封装 | `data` / `value`+`modelValue` / `checkStrictly` / `multiple` / `clearable` / `labelKey` / `childrenKey` / `nodeKey`（节点主键字段名，默认 `id`） |
| `FileUpload` | 文件上传 | `action`(必填) / `value`+`modelValue` / `limit` / `fileSize` / `accept` / `listType` / `tip` |
| `ExcelExportButton` | 前端导出 | `columns` / `data` / `filename` / `format`(xlsx\|csv) / `sheetName` / `disabled` |
| `ExcelImportButton` | 导入 + 字段映射弹窗 + 模板下载 | `columns`(`{prop,label,required,type,example}`) / `accept` / `loading` |
| `RichTextEditor` | 富文本（wangEditor v5），v-model 是 HTML | `modelValue`+`value` / `placeholder` / `height` / `disabled` / `readonly` / `toolbar`；用法见 [docs/rich-text.md](docs/rich-text.md) |

`types.ts` 里是这些组件共享的类型（`CrudColumn` / `SearchField` / `CrudColumnOption` / `TagType`）—— **组件声明的类型和页面传的数据是同一份契约**，改这里两边同时生效。

用法示例看 `frontend/src/views/system/**` 三个页面（用户 / 角色 / 菜单），它们把这套组件用全了。

---

## 权限怎么用（快速版）

| 层级 | 控制点 | 例子 |
|---|---|---|
| 角色 | `role` + `role_permission` 表，页面「系统管理 → 角色权限」分配 | `USER_ADMIN` 拥有 `system:*` |
| 页面 | 路由 `meta.permissions` | `permissions: ["system:user:list"]` |
| 按钮 | `v-permissions` 指令 / `CrudTable` 的 `edit-permission` | `v-permissions="'system:user:create'"` |

权限码由后端 `GET /api/v1/auth/me` 的 `permissions` 字段下发，改角色权限后刷新页面即生效。

★ **菜单是后端驱动的**：登录后前端调 `GET /api/v1/auth/menu` 拿菜单树 → 转成路由 → 动态注册；
数据库没配菜单时回退到前端静态 `asyncRoutes`。**加了前端页面但没在 `sys_menu` 插记录，侧边栏不会有入口。**

---

## 质量门禁：靠机制，不靠自觉

> 目标不是「零 bug」，而是 **bug 不上线**。
> 每道闸门都是机器可判定或有人签字的，不依赖开发者/AI 自己判断「差不多了」。

| # | 闸门 | 落地方式 |
|---|---|---|
| ① | **测试分离** | 写实现的 agent 与写测试的 agent 分开 —— 同一个 agent 写实现又写测试，会为自己的 bug 写一个「证明 bug 不存在」的测试 |
| ② | **契约先行** | `contracts/openapi.yaml` 自动生成 + **双向比对**（契约有代码没有 / 代码有契约没有，都失败） |
| ③ | **CI 门禁** | `scripts/quality-gate.sh` + **git pre-push hook**（本地）+ **GitHub Actions**（远端 PR 也跑，agent 绕不过去） |
| ④ | **覆盖率阈值** | JaCoCo，低于阈值 → `BUILD FAILURE`（阈值只许升不许降） |
| ⑤ | **变异测试** | PIT，把代码故意改坏看测试能不能发现（只出报告） |
| ⑥ | **人工验收** | `scripts/verify.sh` + 浏览器逐页实测（机器替不了人看一眼页面） |
| ⑦ | **安全扫描** | `scripts/security-scan.sh`：Semgrep（SAST）+ Dependency-Check/Trivy（依赖 CVE）+ Gitleaks（密钥） |

```bash
bash scripts/quality-gate.sh            # 全量
bash scripts/quality-gate.sh --fast     # 跳过慢的覆盖率 + 依赖 CVE 扫描
bash scripts/quality-gate.sh --security # 只跑安全扫描
```

> ★ **为什么门禁要放在 CI**：本地 hook 可以被 `git push --no-verify` 绕过，
> **AI agent 一定会绕过它**。只有远端的 required status check 是 agent 够不着的地方。
> `.github/workflows/quality-gate.yml` 在 push 和 PR 时都跑**同一份** `scripts/quality-gate.sh`，
> 三个 job 都被设成了 **required status check**（Repository Ruleset）——
> PR 合并前必须全绿，且要求 1 个 approve。
>
> ★ **clone 之后记得把远端门禁也配上**（不然只有本地 hook）：
> 照 [docs/quality-gate.md 的「远端门禁怎么配的」](docs/quality-gate.md#远端门禁怎么配的可复现)
> 抄一段 `gh api` 命令即可 —— 那边记了几个 GitHub API 的字段名坑。
>
> ⚠️ **注意信任假设**：owner 被设成了 `bypass_mode: always`（owner 可直推 main）。
> 这意味着**只要 agent 拿的是 owner 的凭据，远端门禁也挡不住它**。
> 想让门禁真的挡 agent，就用**权限更小的独立账号 / GitHub App** 跑 agent。

**改了后端接口 → 必须重新生成契约**：

```bash
python3 scripts/gen-contract.py        # 重新生成
bash scripts/contract-check.sh         # 校验一致性
```

契约是三方（前端 / 后端 / 测试）共用的唯一事实来源，**手写必然漂移**，所以它由脚本从代码生成。
不重新生成，pre-push hook 会拦下来。

详见 [docs/quality-gate.md](docs/quality-gate.md)。

---

## 二次开发

**AI 动手前先读这两份**（别跳过，这是模板给 AI 的说明书）：

1. **[docs/extend.md](docs/extend.md)** —— 怎么加一个业务模块、代码放哪、命名约定、
   迁移脚本怎么写、**加了接口要重新生成契约**、**新增模块必须一起建的 5 件事**（含容易漏的菜单与权限码）
2. **[backend/AGENTS.md](backend/AGENTS.md)** —— 后端的 **14 条硬约束**和 **13 个踩过的坑**
   （比如「已执行的 Flyway 迁移一个字都不能改」「类级 `@RequestMapping` 可能是数组」「`{/**}` 在 AntPathMatcher 下静默失效」）

前端约定目前分散在各组件注释和 `frontend/src/**` 的类型定义里。

---

## 还没做的

| 项 | 状态 |
|---|---|
| **业务模块** | ⬜ 全部未做 —— 这是刻意的，见上文「不做」 |
| **字典 / 参数 / 公告 / 部门 / 岗位** | ⬜ 未做 —— 基础模块没有，需要的话按 extend.md 的流程自行新建 |
| **全文搜索** | ⬜ `erp-search` 只有骨架，**没有对外端点** |
| **菜单与前端路由双写** | ⬜ 菜单走后端 `sys_menu`（前端有静态 `asyncRoutes` 兜底）；加新页面时 `sys_menu` 的 component 路径要与前端实际路径对上 |
| **K8s 编排** | ⚠️ 文件在 `deploy/k8s/`，但**没有实测过**（非主要路径） |
| **示例页面 / 组件示例页** | ⬜ 已删除 —— 避免 AI 照抄假数据写法 |

---

## 来源与许可

本模板基于两个开源项目改造：

| 来源 | 用途 | 许可 |
|---|---|---|
| [vue-admin-better](https://github.com/zxwk1998/vue-admin-better)（Vue3 版） | 前端基线 | MIT |
| [erp-me](https://github.com/suhonghai/erp-me) 的 `server/` + `deploy/` | 后端与部署基线 | Apache-2.0 |

许可证全文见 `deploy/LICENSE.frontend` 与 `deploy/LICENSE.backend`。
★ 两个许可都允许商用闭源分发，**保留上游版权声明与 LICENSE 文件**。
