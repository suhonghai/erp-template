# 前端 —— AGENTS.md

> ⚠️ 本文件在**子目录**里，Claude Code 不会自动加载（只加载 cwd 及其上方的指令文件）。
> 改 `frontend` 之前请手动读本文件。

> **目标读者：在本仓库继续开发前端的 AI Agent。**
> 这份文档只写「你 grep 不到、但踩过坑才知道」的东西。
> 组件有哪些 props、目录里有哪些文件 —— 那是 IDE 和 `grep` 的活。
>
> 配套文档：`../docs/extend.md`（怎么加一个业务模块）、`../docs/quality-gate.md`（六道闸门）。

---

## 一、技术栈速查

| | |
|---|---|
| 框架 | Vue **3.5**（`<script setup lang="ts">`）+ Element Plus **2.14** |
| 构建 | Vite **7** + TypeScript **5.6** |
| 状态 | **Pinia 4**（全局唯一状态源，`package.json` 里**没有别的状态管理库**） |
| 路由 | vue-router 5 |
| 测试 | Vitest 5 + @vue/test-utils + jsdom |

---

## 二、目录地图（★ 有两个 layouts，别搞混）

```
frontend/
├── src/                       ← 业务代码在这
│   ├── views/                 页面：index / login / register / profile / system(user·role·menu)
│   ├── components/erp/        ★ 前端公用组件（CrudTable / SearchForm / SearchFormField /
│   │                            ErpOverflowActions / ErpSelect / ErpDropdown / TreeSelect /
│   │                            FileUpload / ExcelExportButton / ExcelImportButton /
│   │                            RichTextEditor）+ types.ts
│   ├── api/                   接口封装（按业务分文件，system.ts 等）
│   ├── stores/                Pinia：user / settings / tabsBar / routes / errorLog / table
│   ├── utils/                 request.ts / validate.ts / theme.ts / icons.ts / handleRoutes.ts / xlsx.ts
│   ├── layouts/               ★ 布局**组件**（侧边栏 / 顶栏 / 头像 / 主题）
│   ├── router/                路由（**index.js，不是 .ts**）
│   ├── config/                setting.config.js 等
│   └── types/                 全局类型声明
└── layouts/                   ← 「布局定制」目录，**不在 src 里**
    ├── index.js
    └── Permissions/           ★ v-permissions 指令（index.js + permissions.js + index.d.ts）
```

★ **两个 layouts 的区别**：
- `src/layouts/` —— 实际渲染用的布局**组件**（侧边栏、顶栏、多标签页）
- `layouts/`（项目根）—— 「布局定制」机制，**`Permissions/` 在这里**
  → 所以 `main.ts` 里是 `import permissions from "../layouts/Permissions"`（相对 `src/` 往上一级）

---

## 三、状态管理（Pinia）

```ts
// main.ts
app.use(createPinia());   // ★ 必须在 app.use(router) 之前
app.use(router);
```

★ **顺序不能换**：路由守卫里第一次调 `useUserStore()` 时，pinia 实例必须已经激活，
否则抛 `no active Pinia`。

- 存用户信息用 `useUserStore()`（`src/stores/user.ts`）
- 存用户信息时注意：`oauthProvider` 字段要一起存 —— 个人中心的「登录方式」靠它显示，
  漏了会永远显示 local

---

## 四、路由与菜单

★ **菜单是后端驱动的**，不是前端写死的：

```
登录 → GET /api/v1/auth/menu 拿菜单树
     → src/utils/handleRoutes.ts 把菜单转成路由
     → router.addRoute() 动态注册
```

- 前端静态 `asyncRoutes` 只剩兜底：菜单树为空 / 接口不可用时，仅加载公共页面（首页、个人中心，`routesStore.setPublicRoutes()`），绝不回退全量后台菜单

★ **坑：`hidden` 要放在路由对象的顶层，不能放 `meta` 里。**

```ts
// ✅ 对 —— 侧边栏读的是 item.hidden
{ path: "/profile", component: ..., hidden: true }

// ❌ 错 —— 放 meta 里侧边栏完全无视
{ path: "/profile", component: ..., meta: { hidden: true } }
```

★ **另一个坑：菜单节点的 `visible=false` 不等于「隐藏但可访问」。**
后端菜单表里 `visible=false` 的节点会被 `handleRoutes.ts` 整个跳过 → 路由不注册 → 访问 404。
想「有路由但不显示在菜单里」，用顶层 `hidden`。

---

## 五、权限（三级）

| 层级 | 怎么控制 |
|---|---|
| 角色 | `role` / `role_permission` 表，页面「系统管理 → 角色权限」分配 |
| 页面 | 路由 `meta.permissions` |
| 按钮 | `v-permissions` 指令 / `CrudTable` 的 `edit-permission`、`delete-permission` |

★ **`v-permissions` 必须在 `main.ts` 注册**（`app.use(permissions)`）。
早期版本从来没注册过，导致全项目 15 处用法（`views/system/{user,role,menu}` + `views/profile`）
全部失效 —— 按钮不会按权限码隐藏，权限形同虚设。改 `main.ts` 时别把这个删了。

权限码由 `GET /api/v1/auth/me` 的 `permissions` 字段下发。

---

## 六、分页（★ 前端 1 基，后端 0 基）

- `el-pagination` 是 **1-based**
- 后端分页参数 `page` 是 **0-based**
- 换算集中在 `src/api/system.ts` 的 `toPageParams()`，**不要在页面里手写 `page - 1`**

```ts
const query = toPageParams({ page, size, ...filters });
```

★ `toPageParams` 会过滤掉 `undefined` / `null` / `""` 的查询条件。
**别用 `pickBy` 之类的写法** —— 它会把 `0` 和 `false` 一起丢掉（`status=0` 这种筛选条件就没了）。

---

## 七、请求封装（`src/utils/request.ts`）

- 基于 axios，**Session Cookie 鉴权**（不是 token）→ 必须 `withCredentials`
- 后端统一响应包 `ApiResponse`：`{ code, msg, data, timestamp, requestId }`
  - 成功码是 `successCode`（`src/config/net.config.ts` 里配的 **`[200, 0]`**）——
    **不是 HTTP 200 就算成功**，得看 body 里的 `code` 在不在这个列表里
- ★ **4xx 不重试**，只有 5xx 和网络错误才重试。
  4xx 是业务错误（参数错、没权限），重试只会放大压力。
  登录接口更是一次都不重试。
- 401 → 清登录态 → 跳登录页
  ★ 跳登录页**不要用 `location.reload()`** —— 会等 2 秒才跳转。
  改成同步清态 + 路由跳转（实测 85ms）

---

## 八、主题色

- 主题色存在 localStorage，刷新后由 `src/utils/theme.ts` 的 `restorePrimaryColor()` 恢复
- ★ 恢复必须在 `app.mount()` **之前**执行，否则首屏会闪一下默认蓝
- ★ SCSS 里**不要写死颜色**：`$base-color-default` 用 `var(--el-color-primary)`。
  写死 `#409eff` 的话，主题切换**编译期就固定了**，切了没反应
- 切主题时记得一起更新 `--el-color-primary-rgb`（`theme.ts` 里做）

---

## 九、公用组件

7 个组件 + `types.ts`，**业务页面直接用，别自己再造**。
props 契约见 `../README.md` 的组件表，用法示例看 `src/views/system/**`（三个页面用全了）。

★ **`TreeSelect` 的 `nodeKey` 要跟后端树接口的主键字段对上**（默认 `id`）。
后端部门树之类的主键常叫 `deptId` —— 对不上的话 el-tree-select 找不到节点，
**选中项回显和高亮会失效**（`modelValue` 传得再对也没用）。

★ **组件声明的类型和页面传的数据是同一份契约** —— 都从 `components/erp/types.ts` 引。
改列定义只改 `types.ts`，两边同时生效。

---

## 十、响应式适配（★ 建议，不是门禁）

完整说明（含三视口实测数据与正反例）在
[`../docs/responsive.md`](../docs/responsive.md)。新页面照这几条写就能三端可用：

| 元素 | 建议 |
|---|---|
| 表格操作列 | `fixed="right"`，宽度 ≤120px；多余操作收进「更多」下拉 |
| 表格次要列 | 用 `min-width`，**别用 `width`**（固定宽就没法压缩） |
| 查询表单 | 直接用 `<search-form>` 组件，**别自己再套 `el-row/el-col`**（组件内部已处理窄屏换行；再套一层会跟组件的断点打架） |
| 弹窗宽度 | `min(560px, 92vw)`；窄屏优先用 `el-drawer` |
| 工具条 | 容器加 `flex-wrap: wrap` |

★ **`views/system/{user,role,menu}` 这三个页面现在已是三端适配的，可以照抄它们的写法**：
列定义按视口分档（`useViewport` 的 `isMobile` / `isCompact`）、窄屏操作列收进「更多」下拉、
弹窗宽度写 `min(560px, 92vw)`、工具条 `flex-wrap: wrap`。
★ 别再写「固定 px 宽 + `fixed="right"`」的老写法 —— 那是 390px 下表格崩掉的根因。

★ 写完在 390px 视口自检：**数据列看得见、按钮点得到、弹窗不溢出、查询表单没挤成一团**。

★ **也可以让脚本自动查**（仓库自带，不用装任何东西）：

```bash
bash frontend/mobile-check.sh          # 全量：所有页面 × 375/390/768/1440
bash frontend/mobile-check.sh --quick  # 迭代用：只查 375 和 1440，快一半
```

页面是**自动发现**的 —— 后端 `sys_menu` 里 `menuType=C` 的记录就是被检查的页面，
**新页面插了菜单记录就自动纳入检查**，不用改脚本。
报告在 `frontend/mobile-check-output/<页面名>/report.md`。
★ 用法细节（前置条件、底图、配置格式）见 [`../docs/responsive.md`](../docs/responsive.md) 第八节。

---

## 十一、类型与测试（★ 提交前必须过）

```bash
cd frontend
pnpm test                  # Vitest，全绿
pnpm exec vue-tsc --noEmit # 类型检查，0 错误
pnpm build                 # 生产构建
```

★ **别用 `@ts-ignore` 绕过类型错误** —— 全项目 `@ts-ignore` / `@ts-expect-error` 是 **0 处**。

★ **`as any` 的现状**（别以为项目里没有）：
- 测试文件里 67 处（mock 第三方对象时用，可以接受）
- **生产代码 11 处**：`src/utils/request.ts` 8 处 + `src/stores/settings.ts` 3 处
- 新代码别再增加。请求/响应体这种地方优先定义 interface 而不是 `any`；
  实在拿不到类型，用 `unknown` + 类型守卫。

★ 项目里**还有 .js 文件**：`src/router/index.js`、`src/config/setting.config.js`。
`tsconfig.json` 里 `allowJs: true` 且 `checkJs: false` —— 这是刻意的，
TypeScript 改造还没覆盖到它们。别在 `.js` 里加新逻辑。

---

## 十二、踩过的坑（改这块代码前先看）

| 坑 | 表现 | 真相 |
|---|---|---|
| `v-permissions` 没注册 | 按钮不按权限码隐藏，也不报错 | `main.ts` 里 `app.use(permissions)` |
| `hidden` 放 `meta` 里 | 侧边栏照样显示 | 侧边栏读的是路由对象顶层 `hidden` |
| 菜单 `visible=false` | 路由不注册 → 访问 404 | `visible=false` 是「整个跳过」，不是「隐藏」 |
| 4xx 被重试 3 次 | 后端报错时前端卡住 | 只有 5xx / 网络错误才重试 |
| `pickBy` 过滤参数 | `status=0` 的筛选条件消失 | 只能剔 `undefined`/`null`/`""` |
| `location.reload()` 跳登录 | 等 2 秒才跳转 | 同步清态 + 路由跳转 |
| 主题切换没反应 | 切了但颜色不变 | SCSS 里写死了 `#409eff`，要用 `var(--el-color-primary)` |
| 图标不显示 | 空白 | `src/utils/icons.ts` 的映射表里，Element Plus **没有** `Crown` / `Terminal` / `Shield` 这些图标，要换成 `Trophy` / `Monitor` / `Lock` |
| 验证码输入框换行 | 输入框和图片上下排 | flex 布局挂在 `:deep(.el-form-item__content)` 上（**不是** `.captcha-item__content`，那个选择器匹配不到任何元素）；样式别写在 `@media (max-width: 992px)` 里（宽屏不生效） |
| 头像看不清 | 深色主题下头像糊在背景里 | 头像外圈加了半透明白描边（`border: 2px solid rgba(255,255,255,.3)` + `background-color: var(--el-color-primary)`）—— 改头像样式时别把它去掉 |
| 上传组件 `action` 缺失 | 上传静默失败 | `action` 是必填 prop |

---

## 十三、动手前先读

1. **本文件**
2. `../docs/extend.md` —— 怎么加一个业务模块（前端那部分）
3. `../docs/responsive.md` —— 新页面要三端可用时的写法建议
4. `../docs/quality-gate.md` —— 改完接口要重新生成契约，推送前门禁会拦

---

## 十四、动效

**完整规范见 [`../docs/motion.md`](../docs/motion.md)** —— token 表、各类交互该用什么动效、
后台系统里的「反例」清单、以及专门给 AI 的落地说明。

速查要点：

1. **动效只为「状态变化有反馈」服务** —— 用户没触发任何操作时，屏幕上不能有东西在动。
   整页入场、无限循环、滚动视差、卡片弹跳，在 ERP 里全是噪音。
2. **参数一律引用 `var(--motion-*)`**（定义在 `src/styles/motion.scss`，已全局引入）：
   时长 120~250ms、缓动只有 ease-out / standard 两档、位移 ≤ 8px、缩放 ≥ 0.98
   —— 不写时长字面量、不用弹跳曲线。
3. **Element Plus 自带的 transition 优先** —— 弹窗、下拉、`ElMessage`、`v-loading`、
   按钮 `:loading` 都别自己重写动画。
4. **列表逐项进入最多错峰 8 项**（间隔 20ms），超出的同时出现；
   错误提示用红字 + 图标，**不要抖动**（错误是要被读的文字）。
5. **必须支持 `prefers-reduced-motion: reduce`** —— CSS 动画由 `motion.scss` 全局兜底，
   JS 动画要用 `src/composables/useMotion.ts` 的 `useReducedMotion()` 自己判断。
6. **液态玻璃只做「壳」**：顶栏 `ErpTop` / 侧边栏 `ErpSide` / 标签栏 `ErpTabs` 用
   `erp-glass`（浅色）或 `erp-glass--dark`（深色）类（材质在 `src/styles/glass.scss`）；
   **表格与表单保持实心**。⚠️ 改这几个组件时**别在 `<style scoped>` 里写 `background`**
   （连 `background: transparent` 都不行）—— scoped 优先级高于全局 `.erp-glass`，
   一写就把玻璃底色顶掉，面板变全透明、字看不清。
7. **玻璃要能降级**：不支持 `backdrop-filter` 或系统开启「减弱透明度」时，
   `@supports` / `prefers-reduced-transparency` 会自动回落到**实心**底色；
   自己写玻璃时也必须留这条兜底（透明不可读 = 事故）。
8. **玻璃背后必须有颜色变化**：页面背景有一层极淡（≤8%）的主题色壁纸
   （`glass.scss` 的 `--erp-wall-*`）—— 没有它，`backdrop-filter` 模糊一块纯色，
   玻璃就退化成普通深色栏（用户会问「我怎么没看到液态玻璃」）。
