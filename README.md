# ERP 模板（erp-template）

> 开箱即用的 ERP 后台管理系统脚手架 —— **clone 下来，改个 `.env`，docker compose 起起来就能用**。
> 登录、权限、审计、通知、附件存储、部署全套都已做好。
> 登录后只有一个欢迎页；**业务模块（订单/客户/商品/库存…）按需用 AI 增量开发**。

```bash
git clone <repo> my-erp && cd my-erp
cp deploy/.env.release.example deploy/.env      # 改掉所有 replace-me
sh deploy/validate-release-config.sh deploy/.env # 启动前校验（拒绝占位值）
docker compose --env-file deploy/.env -f deploy/docker-compose.release.yml up -d
# 打开 https://你的域名 → 用 .env 里的管理员账号登录 → 看到欢迎页
```

---

## 这是什么

| | |
|---|---|
| **前端技术栈** | Vue 3.5 + Element Plus 2.14 + **Vite 7** + **Pinia 4** + **TypeScript**（`src/` 下无 `.js`） |
| **后端技术栈** | Spring Boot 3 + Java 21 + PostgreSQL 16 + Redis(Redisson) + JPA + Flyway + springdoc-openapi |
| **架构** | 七模块分层：`app / domain / infra / auth / search / storage / notification` |
| **鉴权** | **Spring Session + Redis（不是 JWT，登录响应里没有 token）**；RBAC + 路由安全策略注册表 |
| **部署** | 裸机 Docker Compose + 宿主机 Nginx + 容器化 certbot（webroot 模式）自动证书 |
| **多租户** | 命名空间模型：坐标寻址 + 成员角色 + 可见性（`domain/namespace`） |

## 目录结构

```
erp-template/
├── frontend/                   Vue3 前端
│   ├── src/views/index/        ★ 欢迎页（登录后你看到的页面）
│   ├── src/views/login/        登录页
│   ├── src/views/system/       系统管理：用户/字典/参数/公告/部门/岗位
│   ├── src/layouts/            侧边栏/顶栏/多标签页/主题
│   ├── src/components/erp/     通用组件：CRUD 表格/查询区/字典下拉/树选择/文件上传
│   ├── src/api/                接口封装（/api 前缀，同源）
│   └── src/utils/request.js    axios 封装（Session Cookie / 多成功码 / 401 跳登录）
├── backend/                    Spring Boot 后端（七模块）
│   ├── skillhub-app/           → 待改名 erp-app
│   ├── skillhub-auth/          → erp-auth
│   ├── skillhub-domain/        → erp-domain
│   ├── skillhub-infra/         → erp-infra
│   ├── skillhub-search/        → erp-search
│   ├── skillhub-storage/       → erp-storage
│   └── skillhub-notification/  → erp-notification
├── deploy/
│   ├── docker-compose.release.yml  生产编排（后端+前端+PG+Redis）
│   ├── .env.release.example        全部配置项模板
│   ├── nginx.conf.template         反向代理模板
│   ├── certbot/                    ★ HTTPS 证书申请与自动续期
│   ├── k8s/                        Kustomize 部署（可选）
│   └── monitoring/                 Prometheus + Grafana
└── docs/
    ├── deploy.md               裸机部署指南（含 HTTPS 证书申请）
    └── extend.md               ★ 二次开发指南：怎么加一个业务模块
```

## 已做好 vs 待你加

**已做好**（clone 即得，不用再搭）

登录 / 注册 / 退出 · 登录图形验证码 · Spring Session 会话 ·
**三级权限（角色 → 页面 → 按钮）**：RBAC 权限码、路由 `meta.permissions`、`v-permissions` 指令 ·
**菜单管理（菜单入库 + 角色分配菜单 + 后端驱动路由，数据库没配菜单时自动回退静态路由）** ·
用户管理与角色绑定 · 角色权限分配 · 组织架构（部门/岗位）· 数据字典 · 系统参数 · 通知公告 ·
个人中心（资料 + 改密码 + 我的权限）· **偏好设置页（主题色/布局/标签页）** ·
**公共组件示例页（可运行 demo + 可复制代码）** ·
站内消息与 SSE · 操作审计日志 · 附件上传（本地 + S3） · 限流 · 幂等 · 全文搜索 ·
多租户命名空间 · Flyway 数据库迁移 · Docker 部署 · Nginx 反代 · HTTPS 证书 ·
健康检查与 Prometheus 指标 · ERP 欢迎页 · **代码生成器（表单定义 → 前后端 CRUD 骨架）** ·
**Excel 导入导出（xlsx 动态加载，导出 .xlsx / 读取 .xlsx|.xls|.csv）** ·
通用 CRUD 组件（表格/查询区/字典下拉/树选择/文件上传/Excel 导入导出）·
**上游示例页面（表格/表单/上传/导出/富文本/树/图标/图表…，见下）**

**已内置的业务模块**（可直接用，也可当模板照抄）

| 模块 | 菜单入口 | 说明 |
|---|---|---|
| **主数据** | 主数据 → 客户供应商 / 商品 / 仓库 / 计量单位 / 币种 | 5 张 `sys_md_*` 表；含种子数据；删除前有引用检查 |
| **通用单据引擎** | 单据管理 → 单据列表 / 编号规则 | 单据头 + 明细行 + 状态机（草稿→已提交→审核中→已审核→已生效/已作废）+ 编号规则 + 操作台账；金额在领域层用 BigDecimal 计算 |
| **审批流引擎** | 审批流 → 流程模板 / 审批实例 / 我的待办 | 模板（多节点、按角色审批）+ 实例 + 审批记录；审批通过后回写单据状态并记台账 |
| **菜单管理** | 系统管理 → 菜单管理 | 目录 / 菜单 / 按钮三级；配合「角色权限 → 分配菜单」控制页面可见性 |

**待你加**（业务模块，默认为空）

销售订单 / 采购订单的**业务语义** · 出入库 · 库存 · 应收应付 · 收付款 · 项目 · 任务工单 · 报表看板

→ 单据引擎只提供「头 + 行 + 状态机 + 编号 + 台账」这套骨架，具体单据类型（如 `SALES_ORDER`）
的字段语义、库存扣减、财务凭证，需要按业务继续加。

## 上游示例页面

`src/views/examples/` 下有 25 个从上游 fork 过来的示例页（表格、表单、上传、
富文本编辑器、树形控件、图标库、图表、权限按钮、工作流…），侧边栏「示例页面」分组里能找到。

★ **这些页面里的数据是静态假数据，只作组件写法的参考**，不要照着抄业务逻辑。
正式开发请用 `src/components/erp/` 那套自建组件（`CrudTable` / `SearchForm` /
`DictSelect` / `TreeSelect` / `FileUpload` / `ExcelExportButton`），
用法与可复制代码见侧边栏 **「组件示例」→ 业务通用组件**（`/components/erp`）。

## 权限怎么用（快速版）

| 层级 | 控制点 | 例子 |
|---|---|---|
| 角色 | `role` + `role_permission` 表，页面「系统管理 → 角色权限」分配 | `USER_ADMIN` 拥有 `system:*` |
| 页面 | 路由 `meta.permissions` | `permissions: ["system:user:list"]` |
| 按钮 | `v-permissions` 指令 / `CrudTable` 的 `edit-permission` | `v-permissions="'system:user:create'"` |

权限码由后端 `GET /api/v1/auth/me` 的 `permissions` 字段下发，改角色权限后刷新页面即生效。
详见 [docs/extend.md](docs/extend.md) 第六节。

## 还没做的（别误以为 clone 下来就有）

| 项 | 状态 |
|---|---|
| **富文本编辑器** | ⬜ 只有示例页里的 textarea 版本，未接专业编辑器（按「不装第三方依赖」的约定留空） |
| **库存 / 应收应付 / 报表** | ⬜ 未做 —— 单据引擎只到「单据 + 审批」，库存扣减与财务凭证还没写 |
| **审批流的会签 / 或签 / 条件分支** | ⬜ 未做 —— 当前是「按节点顺序、按角色审批」的串行模型，COPY 节点只抄送不阻塞 |
| **包名/模块名仍是 `skillhub-*`** | ⬜ 未改（见 `docs/extend.md` 的说明） |

## 二次开发

看 **[docs/extend.md](docs/extend.md)** —— 怎么加一个业务模块、代码放哪、
命名约定、迁移脚本怎么写、AI 协作时该读什么。

## 来源与许可

本模板基于两个开源项目改造：

| 来源 | 用途 | 许可 |
|---|---|---|
| [vue-admin-better](https://github.com/zxwk1998/vue-admin-better)（Vue3 版） | 前端基线 | MIT |
| [skillhub-me](https://github.com/suhonghai/skillhub-me) 的 `server/` + `deploy/` | 后端与部署基线 | Apache-2.0 |

许可证全文见 `deploy/LICENSE.frontend` 与 `deploy/LICENSE.backend`。
★ 两个许可都允许商用闭源分发，**保留上游版权声明与 LICENSE 文件**。
