# ERP 模板（erp-template）

> 开箱即用的 ERP 后台管理系统脚手架 —— **clone 下来，改个 `.env`，docker compose 起起来就能用**。
> 登录、权限、组织架构、字典、参数、日志、通知、附件、导入导出、部署全套都已做好。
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
| **技术栈** | Vue 3.5 + Element Plus 2.14 + Vite + Pinia + TypeScript（前端）<br>Spring Boot 3 + Java 21 + PostgreSQL + Redis（后端） |
| **架构** | 七模块分层：`app / domain / infra / auth / search / storage / notification` |
| **鉴权** | Session + Redis（不是 JWT）；RBAC + 路由安全策略注册表 |
| **部署** | 裸机 Docker Compose + Nginx + certbot 自动证书 |
| **多租户** | 命名空间模型：坐标寻址 + 成员角色 + 可见性 |

## 目录结构

```
erp-template/
├── frontend/                   Vue3 前端
│   ├── src/views/login/        登录页
│   ├── src/layouts/            侧边栏/顶栏/多标签页/主题
│   ├── src/components/         通用组件（CRUD 表格、字典下拉、文件上传…）
│   ├── src/views/system/       用户/角色/菜单/部门/岗位/字典/参数/日志/公告
│   ├── src/views/dashboard/    ★ 欢迎页 —— 登录后你看到的唯一页面
│   └── src/utils/request.js    axios 封装（token 注入 / 多成功码 / 失败重试 / 防重复提交）
├── backend/                    Spring Boot 后端（七模块）
│   ├── skillhub-app/           → 建议改名 erp-app
│   ├── skillhub-auth/          → erp-auth
│   ├── skillhub-domain/        → erp-domain
│   ├── skillhub-infra/         → erp-infra
│   ├── skillhub-search/        → erp-search
│   ├── skillhub-storage/       → erp-storage
│   └── skillhub-notification/  → erp-notification
├── deploy/
│   ├── docker-compose.release.yml  生产编排（后端+前端+PG+Redis）
│   ├── docker-compose.dev.yml     本地开发编排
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

登录认证 · 角色权限与动态路由 · 用户/角色/菜单管理 · 组织架构 · 数据字典 ·
系统参数 · 操作日志 · 通知公告 · 站内消息与 SSE · 附件存储 · Excel 导入导出 ·
通用 CRUD 页 · 审批流引擎 · 通用单据引擎 · 多租户 · Docker 部署 · Nginx · HTTPS 证书 ·
健康检查与监控

**待你加**（业务模块，默认为空）

客户/供应商 · 商品/物料 · 销售订单 · 采购订单 · 出入库 · 库存 · 应收应付 ·
收付款 · 项目 · 任务工单 · 报表看板

→ 想加哪个就跟 AI 说「我要开发一个订单模块」，AI 会**在现有架构上**接着写，
不会重新搭登录、权限、部署。

## 二次开发

看 **[docs/extend.md](docs/extend.md)** —— 怎么加一个业务模块、代码放哪、
命名约定、迁移脚本怎么写、AI 协作时该读什么。

## 来源与许可

本模板基于两个开源项目改造：

| 来源 | 用途 | 许可 |
|---|---|---|
| [vue3-admin-better](https://github.com/zxwk1998/vue3-admin-better) | 前端基线 | MIT |
| [vue-admin-better](https://github.com/zxwk1998/vue-admin-better)（Vue2 版） | 用户/角色/菜单页与 3 个组件的来源 | MIT |
| [skillhub-me](https://github.com/suhonghai/skillhub-me) 的 `server/` + `deploy/` | 后端与部署基线 | Apache-2.0 |

许可证全文见 `deploy/LICENSE.frontend` 与 `deploy/LICENSE.backend`。
★ 两个许可都允许商用闭源分发，**保留上游版权声明与 LICENSE 文件**。
