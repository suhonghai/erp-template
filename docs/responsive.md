# 响应式适配 —— 开发建议

> **这是一份建议，不是门禁。**
> 项目里没有「响应式检查」这道闸门，写得不完美不会被 CI 拦下。
> 但下面每一条都是**在这个仓库实测出来的**——照着做能省掉一整轮返工。
> 有更好的做法，或者你的场景确实不需要（比如这个页面只在 PC 上用），都可以不照做。

---

## 零、先知道现状（别误判）

在 390（手机）/ 820（平板）/ 1440（PC）三个视口实测跑通的结果
（★ 下面是**修复前**的记录，留着当对照 —— 当时的问题是「元素不溢出视口，
但内容被 flex 压扁」，探针只测溢出，所以漏了一整类）：

| 视口 | 登录页 / 首页 | 业务页（用户/角色/菜单管理） |
|---|---|---|
| **1440 PC** | ✅ | ✅ 完整 |
| **820 平板** | ✅ 侧边栏自动收起 | ⚠️ 右侧固定操作列**压住**了邮箱列 |
| **390 手机** | ✅ 侧边栏遮罩收起、快捷入口两列 | ❌ 数据列被压成一条缝，操作按钮要横滚 500+px 才够得着 |

**现在这些都修好了**，而且修法不在页面里、在**公用组件里**：

| 能力 | 落在哪 | 效果 |
|---|---|---|
| 表格操作列的固定方式 | `CrudTable` 的 `actionFixed` prop（默认 `'auto'`） | 宽屏固定右侧、窄屏自动取消 |
| 列表页整屏 / 表格内部滚动 | 页面根加 `erp-page--fill` + `CrudTable` 的 `fillHeight` | 页面不出现整页纵向滚动，只有表格 body 滚动、表头分页固定 |
| 查询条件自动折叠 | `SearchForm` 按宽度测量，超出的条件进「更多筛选」hover 浮层 | 一行放不下才折叠；浮层宽度自适应且不超过表单宽度 |
| 工具栏 / 操作列按钮自动折叠 | `ErpOverflowActions`（`button` / `link` 两种形态） | 按实际宽度保留能放下的按钮，其余收进「更多」下拉 |
| 查询表单的窄屏布局 | `SearchForm` 组件内置媒体查询 | ≤768 标签在上/控件在下；中宽控件限宽 |
| 分页区、工具条按钮间距 | `CrudTable` / `ExcelExportButton` 组件内 | 窄屏换行、间距不双倍 |
| 视口断点 | `components/erp/useViewport.ts` | 组件与页面的唯一来源，避免两套断点打架 |
| 插槽名解析 | `CrudTable` 统一 `slot → col-${prop}` | 根治「插槽静默不命中」 |

**新页面照常写就能继承这些** —— 不用自己写 `:deep()` 覆盖。

**为什么首页在手机上好好的，业务页却崩了**：

- ✅ **已经适配的部分**（布局外壳一直自带）：
  侧边栏遮罩 + 自动折叠、顶栏/头像/面包屑收缩、登录注册页的三级断点。
  机制在 `frontend/src/layouts/index.vue`（`handleIsMobile` + `device` store 状态）。
- ❌ **从来没适配过的部分**：**业务页面**（当时业务表格页是后加的，照抄了 PC 布局；现已修好，见下表）
  本项目的 `views/system/**` 三个页面是照着 PC 布局写死的。

★ 所以「三端适配」不是修一个回归，是**补一块从未存在过的东西**。
现在这块已经补齐，并且能力下沉到了公用组件 ——
**新建页面照抄 `views/system/{user,role,menu}` 这三个页面就行**（它们现在是三端适配的样板），
或者直接用 `<search-form>` / `<crud-table>`，响应式会自动继承。

### ⚠️ 断点有三套口径，别踩

| 口径 | 值 | 在哪 |
|---|---|---|
| JS 判「移动端」 | **992px** | `layouts/index.vue` 的 `handleIsMobile`（`document.body` 宽度） |
| CSS 收缩 | **768px** | `styles/erp.scss`、`layouts/components/ErpTabs` / `ErpNav` / `ErpAvatar` |
| Element Plus 工具类 | **768px**（`xs`） | `hidden-xs-only` / `hidden-md-and-down` |

768–991px 这一段（**正好是平板**）处于「JS 当手机、CSS 当电脑」的错位区：
侧边栏已经折叠了，但顶栏/头像/面包屑的收缩规则一条都不生效。

**建议**：新代码统一用 **768 / 992** 两个断点——768 与 Element Plus 的 `xs` 对齐（能直接用工具类），
992 与外壳的 `device` 阈值对齐（不改外壳行为，风险最小）。现有三处裸数字暂时不动，别去"统一"它们。

---

## 一、表格（`CrudTable` / `el-table`）

**这是窄屏崩掉的头号原因。** 本项目三个业务页的列最小总宽是 900~1220px，手机只有 390px。

| 建议 | 理由 |
|---|---|
| **操作列必须 `fixed="right"`** | 不固定的话，操作按钮在表格最右侧，横滚 500+px 才够得着 |
| **但操作列宽度压到 ≤120px，多余操作收进「更多」下拉** | `fixed` 列宽 190~320px 时，在 390px 屏上直接吃掉半个视口，内容列被压成一条缝（实测） |
| **次要列用 `min-width` 而不是 `width`** | `width` 固定死，表格无法压缩，只能横滚 |
| **把「窄屏可隐藏」的列标出来** | 头像、序号、描述这类列在手机上不值得占宽度 |
| **保证外层有横向滚动容器** | `el-table` 自带滚动，但列太多时用户会不知道要滑 |

```vue
<!-- ✅ 建议写法：操作列窄、次要列可压缩 -->
<CrudTable
  :columns="columns"
  :data="rows"
  :total="total"
  v-model:page="query.page"
  v-model:size="query.size"
  @load="load"
/>

<!-- columns 定义里给次要列 min-width，操作列保持窄 -->
const columns = [
  { prop: "username", label: "用户", minWidth: 120 },
  { prop: "email",    label: "邮箱", minWidth: 160 },
  { prop: "status",  label: "状态", width: 80 },
  // 头像/序号这类在窄屏可以不给
];
```

```vue
<!-- ❌ 反例：固定宽 + 超宽操作列 = 手机上内容列被压没 -->
<el-table-column label="序号" width="70" />
<el-table-column label="头像" width="80" />
<el-table-column label="邮箱" min-width="200" />
<el-table-column label="操作" width="320" fixed="right" />
```

---

## 二、弹窗（`el-dialog` / `el-drawer`）

本项目现有的弹窗宽度全是写死的：`480px` / `560px` / `640px` / `680px` / `720px`。
Element Plus **不会**自动换算成百分比——窄屏上就是左右溢出被裁掉。

**建议**：宽度一律写成 `min(<设计宽度>px, 92vw)`，一行改动就能自适应。

```vue
<!-- ✅ 建议 -->
<el-dialog v-model="visible" title="编辑" width="min(560px, 92vw)">
<!-- ❌ 反例 -->
<el-dialog v-model="visible" title="编辑" width="560px">
```

★ **窄屏更适合用 `el-drawer`**（从侧边滑入，天然占满宽度且不裁切）。
表单只有一两个字段的（如「重置密码」），`el-drawer` 比 `el-dialog` 更合适。

---

## 三、表单（`SearchForm` / `el-form`）

`SearchForm` 用的是 `el-form :inline="true"`（行内表单）。行内表单在窄屏会
**一行挤两个表单项**，`el-select` / `el-date-picker` 被压到几十像素宽。

**现在已经在 `SearchForm` 组件内部处理好了**（不用页面自己写）：

| 视口 | 表现 |
|---|---|
| **≤768** | 每个表单项**整行一个**，标签在上、控件在下；项间距 14px；按钮组上方有 1px 分隔线，与查询条件分开 |
| **769~1200** | 保持行内，但控件宽度上限 320px —— 否则容器越宽、输入框被拉得越长、比例失调 |
| **>1200** | 原生行内布局 |

★ 写新页面时**直接用 `<search-form>` 就行**，不要自己再套 `el-row/el-col` 栅格 ——
组件内部已经处理了，页面再套一层反而会和组件的断点打架。

⚠️ 有一条踩过的坑：`.el-form-item` 的 `margin-bottom` 在行内布局时被设成了 **0**
（行内时不需要间距），所以切成垂直堆叠后**必须补回间距**，否则项与项贴在一起，
按钮组会紧贴在最后一个输入框下面、看起来像它的附属物。

---

## 四、工具条与按钮组

本项目的工具条（批量启用 / 批量禁用 / 导出 / 刷新）在 390px 下会挤成一排，右侧按钮被截断。

**建议**：工具条容器加 `flex-wrap: wrap`，窄屏时按钮组占满一行。

```css
.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
```

---

## 五、判断「手机端」的两条路

| 方式 | 怎么用 | 适合 |
|---|---|---|
| **复用 `settingsStore.device`** | `settings.device === 'mobile'` | 「手机 vs 桌面」两分，够用。阈值 992（**平板也算 mobile**） |
| **自己判三档** | 见下面的 `useBreakpoint` | 需要区分手机 / 平板 / PC 时 |

```ts
// src/composables/useBreakpoint.ts —— 建议写法（三档，与 768/992 对齐）
import { onMounted, onUnmounted, ref } from "vue";

export function useBreakpoint() {
  const width = ref(window.innerWidth);
  const onResize = () => (width.value = window.innerWidth);
  onMounted(() => window.addEventListener("resize", onResize));
  onUnmounted(() => window.removeEventListener("resize", onResize));

  return {
    width,
    isMobile: () => width.value < 768,    // 手机
    isTablet: () => width.value >= 768 && width.value < 992,  // 平板
    isDesktop: () => width.value >= 992,  // 桌面
  };
}
```

---

## 六、写完页面后的自检清单

**手动查**（最省事）：Chrome DevTools → 设备模拟 → 选 iPhone / iPad → 逐条看。

- [ ] 页面在 390px 下**没有左右晃动**（整页不该出现横向滚动条）
- [ ] 表格的**数据列看得见**（不是只剩一个「序」字）
- [ ] 操作按钮**不用横滚就能点到**（或者至少在明显位置）
- [ ] 弹窗**不超出屏幕**，内容不截断
- [ ] 查询表单**不挤成一团**（一个表单项一行）
- [ ] 工具条按钮**没被截断**
- [ ] 820px（平板）下表格右侧固定列**没有压住**内容列

**自动查**（浏览器控制台粘一段就能跑，零依赖）：

```js
// 粘到 DevTools Console，回车
const vw = window.innerWidth;
const bad = [...document.querySelectorAll('button,a,input,.el-button')]
  .filter(el => { const r = el.getBoundingClientRect();
                  return r.width && (r.right > vw + 1 || r.left < -1); })
  .map(el => (el.innerText || '').trim().slice(0, 12));
console.log('视口', vw, '溢出元素', bad.length, bad);
```

输出 `溢出元素 0` 就说明没有元素跑到屏幕外。

---

## 七、给 AI 的补充说明（写新页面时）

写在 prompt 里或让 AI 读 `frontend/AGENTS.md`：

> 新页面要能同时在手机（390）、平板（820）、桌面（1440）上用。
> 表格：操作列 `fixed="right"` 且宽度 ≤120px，多余操作收进「更多」下拉；
> 次要列用 `min-width`；查询区直接用 `<search-form>` 组件（**别自己套 `el-row/el-col`**）；
> 弹窗宽度写 `min(560px, 92vw)`；工具条加 `flex-wrap: wrap`。
> 写完跑一次自检：`bash frontend/mobile-check.sh`（页面自动发现，新页面不用改脚本）——
> 数据列看得见、按钮点得到、弹窗不溢出。

★ **别照抄 `views/system/{user,role,menu}` 这三个页面的宽度写法**——
它们当时是 PC 优先写的，在手机上实测会崩（见本文第零节）；**现在这三个页面已经改成三端适配了，可以照抄它们的写法**。

---

## 八、手机适配自动自检（脚本）

上面第六节是手动查。仓库里还带了一套**自动自检**：无头 Chrome 打开每个页面截图，
查出横向溢出、点不到的小按钮、字太小、文字被截断、电脑上有手机上却找不到的内容等量化问题。

### 怎么跑

```bash
bash frontend/mobile-check.sh                  # 全量：所有页面 × 375/390/768/1440
bash frontend/mobile-check.sh --quick          # 迭代用：只查 375 和 1440，快一半
bash frontend/mobile-check.sh --save-baseline  # 先存电脑版底图（见下）
```

结果在 `frontend/mobile-check-output/<页面名>/`：`report.md`（结论 + 问题明细）、`report.json`、各宽度截图。
脚本最后会打一份汇总（每页一行），并写到 `frontend/mobile-check-output/report.md`。

### 前置条件

- **后端 8090** 和 **前端 9527** 都要起着：
  - 后端：`cd backend && ./mvnw spring-boot:run`
  - 前端：`cd frontend && pnpm dev`
- 脚本会自动登录后端拿登录态（Cookie + localStorage）注入浏览器 —— 所以**不用手动登录**。
  账号默认 `admin` / `LocalDev@12345`（本地开发凭证），可用环境变量 `ERP_USER` / `ERP_PASSWORD` 覆盖。
- 后端或前端没起来时，脚本会直接提示「请先启动后端 8090 / 前端 9527」并退出，不会打一堆堆栈。

### 页面是**自动发现**的

要检查哪些页面不用维护清单：脚本登录后调 `GET /api/v1/auth/menu`，
把菜单树里 `menuType=C`（菜单/页面）的节点全部收进来，
再补上不在菜单里的 `login` / `register` 两个公开页。

> **新页面只要在后端 `sys_menu` 插了记录，就会自动纳入检查** —— 不用改脚本、也不用改清单。
> 页面名由路径推导（`/system/user` → `system-user`），路由是 hash 模式，
> 实际打开的是 `http://localhost:9527/#/system/user`。

### 首次跑没有底图

第一次跑没有「电脑版底图」，**「电脑版有没有被改坏」这一项会跳过**（报告里写「没有底图，没法比」）。
注意：这时整页的结论仍然是「不合格」，但原因只有「没有底图」这一条 —— 手机端的问题数是 0。
想开这项检查，先跑一次：

```bash
bash frontend/mobile-check.sh --save-baseline   # 存底图
bash frontend/mobile-check.sh                    # 之后每次都会跟底图逐像素对比
```

底图存在每个页面的 `mobile-check-output/<页面名>/baseline/`。**改版式之前先存底图**，
否则改完再存底图就等于「拿新的跟新的比」，永远查不出改动。

### `frontend/mobile-check.json`：要检查哪些交互

这个文件描述「除了页面本身，还要点开哪些菜单/弹窗再截图检查」：

```jsonc
{
  "name": "打开菜单抽屉",       // 状态名
  "page": ["*"],                 // "*" = 所有页面都跑；也可以写 ["system-user"] 只查某个页面
  "optional": true,              // 该页面没有这个元素就跳过，不算缺陷
  "widths": [375, 390, 768],     // 在哪些宽度下查
  "steps": [{ "wait": 1200 }, { "click": ".erp-drawer-toggle" }]
}
```

- `page: ["*"]` = 通用交互，所有页面都跑（**通用交互状态都建议这么写**）。
- `optional: true` = 这个页面上**没有**对应按钮时跳过，**不算缺陷**。
  不写 `optional` 时，找不到元素会记成「打不开「xxx」」的缺陷。
- 通用交互（打开菜单抽屉 / 头像菜单 / 更多操作 / 筛选面板 / 批量操作条 / 行内更多菜单），
  元素类名照抄 `frontend/src/views/system/user/index.vue` 那一套（`.erp-drawer-toggle`、`.avatar-container`、
  `.erp-filter-toggle`、`.crud-card__check`、`.erp-page__more-btn`）。

### 脚本在哪

| 文件 | 作用 |
|---|---|
| `scripts/mobile-check/prepare.mjs` | 登录后端 → 写登录态 → 从菜单里发现页面 → 输出页面清单 |
| `scripts/mobile-check/check.mjs` | 无头 Chrome 逐宽度截图 + 量化检查 + 出报告（零依赖，只需 Node 18+ 和本机 Chrome） |

两个脚本都零依赖，只用 Node 内置模块（`check.mjs` 另外要本机装了 Chrome / Edge / Chromium）。

---

## 附：现状清单（2026-12-10 实测）

写死的固定宽度（`views` + `components/erp`），改的时候顺手换掉：

| 位置 | 宽度 | 是什么 |
|---|---|---|
| `views/system/user/index.vue:99` | 480px | 分配角色弹窗 |
| `views/system/user/index.vue:209` | 190 | 操作列（`fixed="right"`） |
| `views/system/role/index.vue:99` | 560px | 角色弹窗 |
| `views/system/role/index.vue:288` | 320 | 操作列（**没有 `fixed`**） |
| `views/system/menu/index.vue:119` | 680px | 菜单弹窗 |
| `views/system/menu/index.vue:22` | 220px | 搜索框 inline style |
| `components/erp/ExcelImportButton.vue:37,110` | 720px / 640px | 导入映射、预览弹窗 |
| `components/erp/CrudTable.vue:178` | 160 | 操作列默认宽（`actionWidth`） |
