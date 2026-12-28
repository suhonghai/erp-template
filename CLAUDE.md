# ERP 模板 —— 给 AI 助手的项目说明

> 本文件是 **Claude Code 会自动加载**的项目说明入口。
> 完整内容通过下面的 `@` 导入自动注入上下文 —— **不需要你手动去读**。

@AGENTS.md

---

## 补充说明

- **本仓库的硬约束在 `AGENTS.md`**（已通过上面的 `@` 自动导入）。
  里面是跨前后端必须对齐的 6 条 + 前后端硬约束的**清单索引**（Flyway 迁移不能改、
  契约必须重新生成、路由规则顺序敏感、`v-permissions` 必须注册、分页基不匹配…）+ 常用命令。
- **改后端前**还要看 `backend/AGENTS.md`（14 条硬约束的**完整正文** + 13 个踩过的坑）。
- **改前端前**还要看 `frontend/AGENTS.md`（前端约定 + 坑）。
  这两份在子目录，**不会被自动加载** —— 需要时手动读。
- **新建业务模块**：看 `docs/extend.md`（步骤、文件位置、菜单与权限码 SQL、契约）。
- **部署 / HTTPS**：`docs/deploy.md`。
- **门禁怎么用、阈值怎么调**：`docs/quality-gate.md`。

## 浏览器验收:本项目参数

全局纪律见 `~/.claude/CLAUDE.md` 的「浏览器验收:一律走无头」。本项目 specifics:

- dev server:前端 **9527**、后端 **8090**
- 验收脚本:`~/.claude/tools/erp-shot.mjs`(登录 + 注入 Session Cookie + 无头 Chrome 截图,自带鉴权,不用手动登录)

```bash
node ~/.claude/tools/erp-shot.mjs <输出png> [路由hash] [宽] [高]
# 悬停态:      ERP_HOVER='.el-menu-item' node ...
# 点击展开:    ERP_CLICK='.el-sub-menu__title' node ...
# 切主题/布局: ERP_THEME='{"name":"green","layout":"horizontal","header":"horizontal","tabsBar":true}' node ...
```

- **凭据**:账号 `admin` / 密码 `LocalDev@12345`(后端靠 Session Cookie 鉴权,前端另存 `localStorage['erp-token-2024']` 作已登录标记,两个都要)。
- **Element Plus 的坑**:子菜单靠 mouseenter 展开,`el.click()` 触发不了 —— 要给子菜单发真实 mouseenter 事件(通用 CDP 做法见 `~/.claude/memory/browser-and-cleanup.md`)。

## 后端日志

`backend/logs/restart*.log` **没有 logrotate,每次重启追加** → 定期清。
