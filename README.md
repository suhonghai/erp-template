# ERP 模板（erp-template）

> **基础设施 + 前端公用组件 + 一键部署（含 HTTPS）+ 质量门禁。**
> clone 下来、改个 `.env`、`docker compose` 起起来就能用。
> **业务功能不内置** —— 按自己的需要在这个框架上开发。

```bash
git clone <repo> my-erp && cd my-erp
cp deploy/.env.release.example deploy/.env       # 改掉所有 replace-me
sh deploy/validate-release-config.sh deploy/.env  # 启动前校验（拒绝占位值）
docker compose --env-file deploy/.env -f deploy/docker-compose.release.yml up -d
# 打开 http://localhost → 用 .env 里的管理员账号登录 → 看到欢迎页
```

### 登录账号密码

**账号永远是 `admin`**（要改就改 `deploy/.env` 的 `ERP_BOOTSTRAP_ADMIN_USERNAME`），
**密码分三种情况**：

| 你的情况 | 密码 |
|---|---|
| **按上面的快速开始用 docker compose 部署**（新用户） | **你自己在 `deploy/.env` 里设的那个** —— 模板里是 `replace-me-admin-password` 占位符，`validate-release-config.sh` 会**拒绝**它，所以 `cp` 之后**必须改** |
| **本地开发 `make dev`**（新用户） | `ChangeMe!2026`（代码里的兜底默认值，数据库全新时用它） |
| **数据库已经存在**（老用户） | 当初设的那个 —— 见下面 |

★ **为什么同一个项目密码会不一样**：管理员账号是**首次启动时创建、之后不再覆盖**的。
  所以密码取决于「这个数据库是谁、什么时候建的」，配置里改密码对已有的库**不生效**。

- 忘了密码：清掉 `local_credential` 里管理员的记录重新 bootstrap，或直接改库
  （密码是 BCrypt 哈希，不能写明文）。
- 登录后**立刻改密码**（右上角头像 → 个人中心 → 修改密码）。
  ★ 密码策略：最少 8 位 + 至少 3 种字符类型（大小写/数字/特殊符），
  所以 `123456` 这种会被改密接口拒绝。
- 另有两个内置测试账号 `local-user` / `local-admin`，**没有密码、不能登录**，
  只是给本地开发占 user_id 用来绑角色和权限。
- 也可以在登录页点「立即注册」自己注册一个普通账号。

> ★ **用 HTTP 调试时，`deploy/.env` 里的 `SESSION_COOKIE_SECURE` 必须保持 `false`**。
> 设成 `true` 的话，浏览器收到带 `Secure` 的会话 cookie 后在 HTTP 下**不会回传**，
> 表现是「登录接口返回 200，但页面立刻被踢回登录页」—— 很难查。
> 真正上了 HTTPS 之后再改成 `true`（见 [docs/deploy.md](docs/deploy.md)）。

---

## 这个项目做什么、不做什么

**做**（clone 即得，不用再搭）

| | |
|---|---|
| **后端骨架** | Spring Boot 4 七模块分层、PostgreSQL 16 + Flyway 迁移、Redis 会话、RBAC 权限、审计日志、通知、附件存储、多租户命名空间 |
| **前端骨架** | Vue 3.5 + Element Plus + Pinia 4 + TypeScript、登录/注册/验证码/个人中心、用户/角色/菜单管理、**后端驱动的菜单与路由** |
| **前端公用组件** | CRUD 表格、查询表单、树选择、文件上传、Excel 导入导出、富文本编辑器（见下） |
| **一键部署** | Docker Compose（前后端 + PG + Redis）、宿主机 Nginx 反代、**HTTPS 证书申请与自动续期**、K8s 编排、Prometheus 监控 |
| **质量门禁** | 八道机器可判定的检查：后端测试 / 契约一致性 / 契约破坏性变更 / 覆盖率 / 增量覆盖率 / 前端测试 / 类型检查 / 安全扫描（见 [docs/quality-gate.md](docs/quality-gate.md)） |

> **哪些功能打开就能用，哪些只有 API** —— 别把「后端骨架里列了」当成「界面里现成的」：
>
> | 界面里直接可用 | 只有后端 API（前端页面要自己写） |
> |---|---|
> | 登录 / 注册 / 图形验证码 / 个人中心 | 多租户命名空间（`/api/v1/namespaces`） |
> | 用户管理 / 角色权限 / 菜单管理 | 站内通知与通知偏好（`/api/v1/notifications`） |
> | 附件上传下载（前端有 FileUpload 组件） | 审计日志（`/api/v1/admin/audit-logs`） |
> | 后端驱动的侧边栏菜单与路由 | API Token 管理（`/api/v1/tokens`，CLI 设备码登录依赖它） |
> | | 资料审核（`/api/v1/admin/profile-reviews`）/ 账号合并（`/api/v1/account/merge`）/ 密码重置 / OAuth 身份绑定 |
>
> 数据库里那 20 张表就是这些功能的落地 —— 每一张都有活的实体、Service 和 Controller，
> 不是空壳；只是其中一部分**没做前端页面**。

**不做**

- ❌ **业务模块**（订单 / 客户 / 商品 / 库存 / 应收应付 / 报表…）—— 一个都不内置
- ❌ **代码生成器** —— 不用表单定义生成 CRUD 骨架
- ❌ **单据引擎 / 审批流引擎 / 主数据引擎** —— 那些是业务形态，不该由脚手架替你决定
- ❌ 示例页面（`views/examples/`）—— 已删除

> **为什么删**：模板的价值是「稳定的框架 + 可信的质量保障」，不是「一堆半成品的业务」。
> 业务怎么做，按 [docs/extend.md](docs/extend.md) 的约定自己开发。

---

## 技术栈

| | |
|---|---|
| **前端** | Vue **3.5** + Element Plus **2.14** + Vite **7** + **Pinia 4** + TypeScript 5.6 + vue-router 5 |
| **前端测试** | Vitest 5 + @vue/test-utils + jsdom |
| **后端** | Spring Boot **4.2.1** + Java **21** + Maven 多模块（**7 个**） |
| **持久化** | PostgreSQL **16** + JPA（`ddl-auto=validate`）+ **Flyway** |
| **缓存/会话** | Redis **7** + Redisson；`spring-session-data-redis`（会话存 Redis） |
| **鉴权** | **Spring Session + Cookie（浏览器登录没有 token）**；RBAC + 路由安全策略注册表 |
| **接口文档** | springdoc-openapi（`/v3/api-docs`、`/swagger-ui`）；**契约文件自动生成** |
| **部署** | 裸机 Docker Compose + **宿主机 Nginx** + **容器化 certbot**（webroot 模式，证书落宿主机） |

---

## 目录结构

```
erp-template/
├── CLAUDE.md                   ★ AI 助手的入口（Claude Code 自动加载，内含 @AGENTS.md 导入）
├── AGENTS.md                   ★ 总入口：跨端必须对齐的 6 条 + 前后端硬约束索引 + 常用命令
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
├── contracts/openapi.yaml      ★ 接口契约（**自动生成**，前后端共用的唯一事实来源）
├── deploy/
│   ├── docker-compose.release.yml  生产编排（后端+前端+PG+Redis）
│   ├── docker-compose.https.yml    HTTPS 编排（容器内 nginx 直接终止 TLS）
│   ├── .env.release.example        全部配置项模板
│   ├── nginx.conf.template         反代模板（容器内 nginx）
│   ├── certbot/                    ★ HTTPS 证书申请与自动续期
│   ├── k8s/                        Kustomize 部署（可选）
│   └── monitoring/                 Prometheus + Grafana
├── scripts/                    部署 / 备份 / 恢复 / 质量门禁脚本
└── docs/
    ├── extend.md               二次开发指南（怎么加一个业务模块）
    ├── responsive.md           响应式适配建议（手机 / 平板 / PC 三端）
    ├── deploy.md               裸机部署指南（含 HTTPS）
    ├── quality-gate.md         质量门禁怎么用
```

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

★ **local profile 的默认数据库密码是 `erp_dev`**，与 `deploy/docker-compose.dev.yml`
  里的 postgres 密码**配套**。别把 release 模式的 `deploy/.env` 和 local profile 混用
  （两者的密码不同）。

---

## 前端公用组件

`frontend/src/components/erp/` —— 开发业务页面直接用，别自己再造一遍。

| 组件 | 能力 | 关键 props |
|---|---|---|
| `CrudTable` | 表格 + 分页 + 加载态 + 多选 + 树形行；`fill-height` 时固定整页高度、只有表格 body 内部滚动 | `columns` / `data` / `total` / `page`+`size`(v-model) / `loading` / `rowKey` / `selection` / `treeProps` / `edit-permission` / `delete-permission` / `fill-height`；插槽 `col-{prop}` |
| `SearchForm` | 查询表单区（自己不取数）；按实际宽度自动折叠，放不下的条件鼠标悬停「更多筛选」时显示在玻璃浮层里（宽度按条件数量自适应且不超过表单宽度）；手机端为底部筛选面板 | `fields` / `modelValue`(v-model) / `inline` / `loading` / `maxVisibleFields`(0=自动)；发 `search` 事件；`type` ∈ input/select/date/daterange/tree |
| `SearchFormField` | 单个查询字段控件（SearchForm 内部复用，也处理浮层内下拉/日期 popper 层级） | `field`(`SearchField`) / `modelValue`；发 `update:modelValue` |
| `ErpOverflowActions` | 按钮多时按宽度自动折叠进「更多」下拉（工具栏 / 表格操作列通用）；支持权限过滤、禁用、图标 | `actions`(`OverflowAction[]`) / `variant`(button\|link) / `trigger` / `placement` / `gap` / `maxVisible`；发 `select` 事件；`OverflowAction` 支持 `key` / `label` / `icon` / `type` / `disabled` / `permission` / `danger` / `onClick` |
| `TreeSelect` | `el-tree-select` 封装 | `data` / `value`+`modelValue` / `checkStrictly` / `multiple` / `clearable` / `labelKey` / `childrenKey` / `nodeKey`（节点主键字段名，默认 `id`） |
| `FileUpload` | 文件上传 | `action`(必填) / `value`+`modelValue` / `limit` / `fileSize` / `accept` / `listType` / `tip` |
| `ExcelExportButton` | 前端导出 | `columns` / `data` / `filename` / `format`(xlsx\|csv) / `sheetName` / `disabled` |
| `ExcelImportButton` | 导入 + 字段映射弹窗 + 模板下载 | `columns`(`{prop,label,required,type,example}`) / `accept` / `loading` |
| `RichTextEditor` | 富文本（wangEditor v5），v-model 是 HTML | `modelValue`+`value` / `placeholder` / `height` / `disabled` / `readonly` / `toolbar` |

`types.ts` 里是这些组件共享的类型（`CrudColumn` / `SearchField` / `CrudColumnOption` / `OverflowAction` / `TagType`）—— **组件声明的类型和页面传的数据是同一份契约**，改这里两边同时生效。

用法示例看 `frontend/src/views/system/**` 三个页面（用户 / 角色 / 菜单），它们把这套组件用全了
（用户 / 角色页的工具栏和操作列已接入 `ErpOverflowActions` 自动折叠）。

> 公共玻璃浮层 `src/components/GlassPopover.vue` 额外提供 `hoverGuardSelector`（浮层内打开下拉/日期面板时鼠标移出不关闭）和 `ignoreOutsideSelector`（点击被 Teleport 出去的子弹层不算点击外部），SearchForm 的「更多筛选」浮层已使用。

---

## 权限怎么用（快速版）

| 层级 | 控制点 | 例子 |
|---|---|---|
| 角色 | `role` + `role_permission` 表，页面「系统管理 → 角色权限」分配 | `USER_ADMIN` 拥有 `system:*` |
| 页面 | 路由 `meta.permissions` | `permissions: ["system:user:list"]` |
| 按钮 | `v-permissions` 指令 / `CrudTable` 的 `edit-permission` | `v-permissions="'system:user:create'"` |

权限码由后端 `GET /api/v1/auth/me` 的 `permissions` 字段下发，改角色权限后刷新页面即生效。

★ **菜单是后端驱动的**：登录后前端调 `GET /api/v1/auth/menu` 拿菜单树 → 转成路由 → 动态注册；
数据库没配菜单 / 用户没有菜单授权时，只加载公共页面（首页、个人中心），不会回退到全量后台菜单。**加了前端页面但没在 `sys_menu` 插记录，侧边栏不会有入口。**

---

## 质量门禁

> 目标不是「零 bug」，而是 **bug 不上线** —— 每道检查都是机器可判定的，不靠人（或工具）自己判断「差不多了」。

| 检查 | 落地方式 |
|---|---|
| **后端测试** | `./mvnw test`（513 个用例） |
| **契约一致性** | `contracts/openapi.yaml` 自动生成 + **双向比对**（契约有代码没有 / 代码有契约没有，都失败） |
| **契约破坏性变更** | `scripts/contract-breaking-check.sh`（oasdiff）—— 契约「和代码一致」≠「对客户端安全」：删接口、把必填改可选，客户端会崩 |
| **覆盖率** | JaCoCo 绝对值 0.77 + **增量 0.80**（只管本次改动的代码行） |
| **变异测试** | PIT，把代码故意改坏看测试能不能发现。核心档是**硬门禁**（存活变异数 > 12 即失败） |
| **前端测试** | Vitest（348 个用例，7 个公用组件全覆盖） |
| **类型检查** | `vue-tsc`（前端）、`mvn` 编译（后端） |
| **安全扫描** | `scripts/security-scan.sh`：Semgrep（SAST）+ Dependency-Check/Trivy（依赖 CVE）+ Gitleaks（密钥） |

```bash
bash scripts/quality-gate.sh            # 全量
bash scripts/quality-gate.sh --fast     # 跳过慢的覆盖率
bash scripts/quality-gate.sh --backend  # 只跑后端
bash scripts/quality-gate.sh --frontend # 只跑前端
bash scripts/quality-gate.sh --security # 只跑安全扫描
```

**改了后端接口 → 必须重新生成契约**：

```bash
python3 scripts/gen-contract.py        # 重新生成
bash scripts/contract-check.sh         # 校验一致性
```

契约是前后端共用的唯一事实来源，**手写必然漂移**，所以它由脚本从代码生成。

**本地提交前自动跑**：`git config core.hooksPath .githooks`（一次性设置，之后每次 push 自动执行）。
**远端也跑**：`.github/workflows/quality-gate.yml` 在 push 和 PR 时都跑**同一份** `scripts/quality-gate.sh`。
★ clone 之后记得把远端门禁也配上（不然只有本地 hook）——
照 [docs/quality-gate.md 的「远端门禁怎么配的」](docs/quality-gate.md#远端门禁怎么配的可复现)
抄一段 `gh api` 命令即可。

详见 [docs/quality-gate.md](docs/quality-gate.md)。

---

## 二次开发

看 **[docs/extend.md](docs/extend.md)** —— 怎么加一个业务模块、代码放哪、命名约定、
迁移脚本怎么写、改了接口要重新生成契约、新增模块必须一起建的东西（含容易漏的菜单与权限码）。

后端的硬约束与踩过的坑记在 `backend/AGENTS.md`（比如「已执行的 Flyway 迁移一个字都不能改」「类级 `@RequestMapping` 可能是数组」），前端约定在各组件的注释与 `frontend/src/**` 的类型定义里。

---

## 还没做的

| 项 | 状态 |
|---|---|
| **全文搜索** | ⬜ `erp-search` 只有骨架，**没有对外端点** |
| **菜单与前端路由双写** | ⬜ 菜单走后端 `sys_menu`，空菜单时只加载公共页面（首页 / 个人中心）；加新页面时 `sys_menu` 的 component 路径要与前端实际路径对上 |
| **业务页三端适配** | ✅ 已适配：手机 / 平板 / PC 三档都实测过（9 路由 × 3 视口 = 27 个组合，零溢出、零压缩）。响应式能力已下沉到公用组件，新页面自动继承 —— 写法见 [docs/responsive.md](docs/responsive.md) |
| **K8s 编排** | ⚠️ 文件在 `deploy/k8s/`，但**没有实测过**（非主要路径） |

---

## 许可

本项目按目录区分许可，自研与修改部分版权归 **SueSea** 所有（`Copyright (c) 2026 SueSea`）：

| 范围 | 许可 | 版权声明与许可证全文 |
|---|---|---|
| `frontend/` | MIT | 上游原版权 `Copyright (c) 2020 good luck` + 本项目修改 `Copyright (c) 2026 SueSea` → [frontend/LICENSE](frontend/LICENSE) |
| `backend/` | Apache-2.0 | 上游原版权 `Copyright 2026 iFlytek Co., Ltd.`（保留）+ 本项目修改声明 → [backend/LICENSE](backend/LICENSE)、[NOTICE](NOTICE) |
| `deploy/` | Apache-2.0 | 同 backend → [deploy/LICENSE](deploy/LICENSE) |
| 根目录其余内容（`docs/`、`scripts/`、`contracts/` 等） | MIT | [LICENSE](LICENSE) |

★ 前端的 MIT 与后端的 Apache-2.0 来自上游开源项目，**原版权声明与许可全文必须保留**：
MIT 要求随副本附带版权与许可声明；Apache-2.0 要求附带许可证与 NOTICE、并声明修改。
请勿删除或改写 `frontend/LICENSE`、`backend/LICENSE`、`deploy/LICENSE`、`NOTICE`。
本项目新增与修改部分的版权归 SueSea；第三方组件声明见 [NOTICE](NOTICE)。
