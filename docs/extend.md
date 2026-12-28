# 二次开发指南 —— 怎么加一个业务模块

> ★ **这份文档 AI 也要读**。让 AI 加模块前先读它，产出的代码才会跟现有架构一致。
>
> 目标读者：开发者 / AI Agent
>
> 文档同步时间：2026-12-08（对应后端业务模块清理后：字典/参数/公告/部门岗位、主数据、
> 通用单据、审批流、示例页均已移除；契约机制与前端公用组件已补全）

---

## 零、先记住三条铁律

1. **不新建 Maven 模块** —— 七模块结构已定（`app / domain / infra / auth / search / storage / notification`），
   新功能放进对应模块，不另起炉灶
2. **domain 不依赖 infra / storage** —— 依赖倒置：端口接口定义在 domain，实现在 infra
3. **不自己发明权限体系** —— 后端用 `@PreAuthorize("hasAnyRole('USER_ADMIN','SUPER_ADMIN')")` +
   `RouteSecurityPolicyRegistry` 集中声明路由；前端用既有的 `v-permissions` 指令控制按钮显隐

违反这三条，代码会越走越偏，后面没人敢动。

### 这个模板**不提供**什么（别去引用不存在的类）

模板只提供基础设施 + 前端公用组件 + 质量门禁，**不做业务功能**。
下面这些模块**已经被移除**（迁移历史已 squash 成 V1 基线 + V2 种子，当前已不含这些表/菜单）：
数据字典、系统参数、通知公告、部门岗位、主数据（客户/商品/仓库/单位/币种）、
通用单据引擎、审批流引擎。

同样**不存在**的东西：示例页面目录、组件示例页路由、代码生成器、字典下拉组件。

需要这些功能时，按本文第四、八节的标准流程**自己新建**，不要假设模板里已经有一套。

---

## 一、一个业务模块由什么组成

以「订单」为例，前后端各 6 块：

### 后端

| # | 位置 | 内容 |
|---|---|---|
| 1 | `backend/erp-domain/src/main/java/com/suesea/erp/domain/<模块>/` | 领域实体、状态枚举、repository 端口接口、领域服务（状态机在这里） |
| 2 | `backend/erp-infra/src/main/java/com/suesea/erp/infra/jpa/` | 端口的 JPA 实现（`<模块>JpaRepository.java`） |
| 3 | `backend/erp-app/src/main/java/com/suesea/erp/dto/` | 请求/响应 DTO（record，字段 camelCase） |
| 4 | `backend/erp-app/src/main/java/com/suesea/erp/service/` | AppService（用例编排，「这个端点做什么」） |
| 5 | `backend/erp-app/src/main/java/com/suesea/erp/controller/admin/` | 管理端 Controller（只做参数校验与响应封装） |
| 6 | `backend/erp-app/src/main/resources/db/migration/` | Flyway 迁移 `V{下一个序号}__{描述}.sql` |

★ **照抄现有的系统管理模块**（真实存在的类，别照抄不存在的）：
菜单 `SysMenuService` + `SysMenuController`、角色 `SysRoleService` + `SysRoleController`、
用户 `AdminUserAppService` + `UserManagementController`。
它们的分层、命名、响应包装（`ApiResponse` + `ApiResponseFactory`）就是模板。

★ 管理端 Controller 都继承 `BaseApiController`，用 `ok("response.success.read", data)`
这样的方法包装响应（**只有 `ok(...)` 一个出口**，成功/新建/更新都靠 messageCode 区分），
**不要自己 new ApiResponse**。

### 前端

| # | 位置 | 内容 |
|---|---|---|
| 1 | `frontend/src/api/<模块>.ts` | 接口封装 |
| 2 | `frontend/src/views/<模块>/index.vue` | 列表页（查询区 + 表格 + 分页 + 弹窗编辑） |
| 3 | `frontend/src/views/<模块>/components/` | 表单弹窗、详情抽屉 |
| 4 | `frontend/src/views/<模块>/form.ts` | 表单字段定义 |
| 5 | `frontend/src/views/index/index.vue` | 在 ERP 欢迎页加该模块的快捷入口 |
| 6 | `frontend/src/router/index.js` | **静态路由兜底**（正常路径是后端菜单表，见第七节） |

★ **不要重写表格/查询区**：直接用现成的通用组件，清单见第五节。

---

## 二、命名约定

★ **规则本身在 [`../backend/AGENTS.md`](../backend/AGENTS.md) 第四节**（那是硬约束，改代码前先看）。
这里是一张**带真实例子的速查表**：

| 东西 | 约定 | 例（都是真实存在的类） |
|---|---|---|
| Flyway 迁移 | `V{序号}__{snake_case 描述}.sql` | `V6__sys_sales_order.sql` |
| 领域包 | 小写单数 | `salesorder` |
| 领域实体 | `<名>.java` | `SysMenu.java`、`SysRoleMenu.java` |
| 状态枚举 | `<名>Status.java` | `SysMenuType.java` |
| domain 端口 | `<名>Repository.java` | `SysMenuRepository.java` |
| infra 实现 | `<名>JpaRepository.java` | `SysMenuJpaRepository.java` |
| AppService | `<名>AppService.java` | `AdminUserAppService.java` |
| Controller | `<名>Controller.java` | `SysMenuController.java` |
| DTO | `<名>Request.java` / `<名>Response.java` | `SysMenuRequest.java` / `SysMenuResponse.java` |
| 前端 API | `<模块>.ts` | `system.ts` |
| 前端页面目录 | kebab-case | `sales-order/` |
| 权限码 | `<模块>:<对象>:<动作>` | `system:user:list` |

★ **数据库表名统一 `sys_` 前缀**（现存：`sys_menu` / `sys_role_menu` / `sys_attachment`）。

★ **一个模块的完整改动 = 5 件事**，少一件就「接口能调但页面进不去」或「菜单看不到」，
清单见第八节。

---

## 三、业务单据怎么设计（通用约定，不是现成功能）

★ 模板里**没有**现成的单据引擎。下面是你自己写业务单据时应该遵守的约定。

| 部分 | 约定 |
|---|---|
| 单据头 | 单号（按编码规则生成）· 客户/供应商 · 单据日期 · 金额合计 · 状态 · 备注 |
| 明细行 | 商品 · 数量 · 单价 · 金额 · 税率 · 折扣 |
| 状态机 | 草稿 → 已提交 → 审核中 → 已审核 → 已生效 → 已作废 |
| 台账 | 每个业务动作写一条台账记录，报表只读台账，不 JOIN 业务表算 |

★ 状态迁移**必须**在领域服务里做（`xxxService.changeStatus(...)`），Controller 里不许直接改状态字段。

★ **金额与数量在领域层算**，不在 SQL 里算、也不在前端算：金额 2 位小数、数量 3 位小数，
`BigDecimal` + `RoundingMode.HALF_UP`，折扣/税率的行金额计算放领域服务。

★ **库存扣减与回滚必须幂等**（`X-Request-Id` + 幂等表，机制已内置，直接用
`backend/erp-app/src/main/java/com/suesea/erp/filter/IdempotencyInterceptor.java`），
且扣减与回滚放在**同一个领域服务**里。

---

## 四、前端约定（★ Pinia + TypeScript）

### 状态管理：Pinia

```ts
import { useUserStore } from '@/stores/user'

const userStore = useUserStore()
userStore.username          // userId
userStore.userInfo?.displayName
userStore.userInfo?.platformRoles
userStore.permissions
```

★ **不要用 `this.$store` / `useStore()`** —— 状态管理统一用 Pinia。
Options API 组件里用 `setup()` 返回 store 实例。

★ Pinia 有个坑：**不要把 store 直接解构**（`const { isTabs } = settingsStore` 会丢响应性），
要么整体用 `settingsStore.isTabs`，要么用 `storeToRefs`。
★ **鉴权是 Spring Session + Cookie，登录响应里没有 token** —— 别自己加 token 逻辑，
别在请求拦截器里塞 `Authorization: Bearer ...`，也别去读 `localStorage` 里的 token。

### 语言：TypeScript

- **新增代码一律用 `.ts` / `<script setup lang="ts">`**
- 存量例外只有两个 `.js`：`frontend/src/router/index.js`、`frontend/src/config/setting.config.js`
  —— 它们是既有文件，**别新写 `.js`**，也别为了「统一」去改这两个文件
- 类型不确定时用 `any` + 注释，**不要为了写类型而重写逻辑**
- `import pkg from '../../../package.json'` 需要 `resolveJsonModule: true`（已配）

### 接口调用

```ts
import request from '@/utils/request'

// ★ baseURL 已经是 /api（frontend/src/config/net.config.ts），这里只写 /v1/... 这一段
export function getList(params: any) {
  return request({ url: '/v1/admin/xxx', method: 'get', params })
}
```

★ **分页页码**：后端是 **0-based**（`PageRequest.of(page, size)`），前端 `el-pagination` 是 1-based。
`frontend/src/api/system.ts` 的 `toPageParams()` 已做换算，照抄它。

★ **`status` 字段的取值**：`sys_*` 模块统一用 `"1"`=启用 / `"0"`=停用，
集中在 `frontend/src/views/system/constants.ts` 的 `STATUS_OPTIONS`
（后端常量：`backend/erp-domain/.../domain/system/SysStatus.java`）。

★ **一个会静默丢字段的坑（已修，别改回去）**

`frontend/src/utils/request.ts` 原来有 `pickBy(config.data, identity)` —— 它会把值为
**`0` / `false` / `""`** 的字段**从请求体里剔除**。后果：金额 0、排序 0、状态 `"0"` 全丢，
后端收到的是缺字段的请求体。现已改成只剔 `undefined` / `null`。
**改这个文件时别把 `pickBy` 加回来。**

### 权限：页面级 + 按钮级（三级权限的落点）

权限链路只有一条：

```
role（角色） → permission（权限码，如 system:user:create）
            → 后端 /api/v1/auth/me 的 permissions 字段
            → 前端 useUserStore().permissions（角色标识 + 权限码的并集）
```

**页面级**：路由 `meta.permissions` 里写权限码，守卫按权限码过滤整棵路由树。

```js
{
  path: "/system/user",
  name: "SystemUser",
  component: () => import("@/views/system/user/index.vue"),
  meta: {
    title: "用户管理",
    icon: "user",
    permissions: ["system:user:list"], // ← 没有这个码就看不到菜单/直接访问进 404
  },
}
```

- 某个分组下的子页面全被过滤掉时，**整组一起隐藏**（不会留空目录）
- `SUPER_ADMIN` 由 `RbacService` 特判为拥有全部权限码，不用逐个授权

**按钮级**：`v-permissions` 指令，全局注册，判断依据同上。

```html
<!-- 有任意一个即显示 -->
<el-button v-permissions="['system:user:update', 'system:user:create']">编辑</el-button>
<!-- 必须同时具备 -->
<el-button v-permissions.all="['a', 'b']">批量操作</el-button>
<!-- 无权限时置灰而不是移除（会带 title 说明原因） -->
<el-button v-permissions.disable="'system:user:delete'">删除</el-button>
```

- 实现在 `frontend/layouts/Permissions/permissions.js`（注意是 `mounted` 钩子，Vue 3 没有 `inserted`）
- `CrudTable` 的 `edit-permission` / `delete-permission` 作用在内置的编辑/删除按钮上
- 新增权限码要写迁移（`INSERT INTO permission ...` + 授给内置角色），照抄 `V2__seed_data.sql`（权限码 + 授权写法）

### 附件上传（模板已内置）

| 端 | 说明 |
|---|---|
| `POST /api/v1/attachments` | multipart 字段名 `file`，返回 `{ id, name, url, contentType, size }` |
| `GET /api/v1/attachments/{id}` | 同源下载，浏览器自动带 Session Cookie |
| 前端 | `<file-upload v-model="url" action="/api/v1/attachments" />`（组件已开 `with-credentials`） |
| 存储 | 二进制走 `ObjectStorageService`（`backend/erp-storage/`，默认本地磁盘，配了 S3 走 S3），元数据存 `sys_attachment` |

---

## 五、前端公用组件速查表

全部在 `frontend/src/components/erp/`，**都是真实存在的**。新页面直接用，别重写。

| 组件 | 能力 | 关键 props | v-model / 事件 |
|---|---|---|---|
| `CrudTable.vue` | 表格 + 分页 + 加载态 + 空态 + 多选 + 树形行；`fill-height` 时固定整页高度、表头/分页固定、只有表格 body 内部滚动 | `columns`(`CrudColumn[]`)、`data`、`total`、`loading`、`rowKey`、`selection`、`showEdit`/`showDelete`、`edit-permission`/`delete-permission`、`treeProps`、`showPagination`、`pageSizes`、`emptyText`、`tagEffect`、`fillHeight` | `v-model:page` / `v-model:size`；事件 `query`、`refresh`、`row-edit`、`row-delete`、`selection-change`；插槽 `col-{prop}` |
| `SearchForm.vue` | 查询表单（**只渲染表单，不取数**）；按实际宽度自动折叠，放不下的条件鼠标悬停「更多筛选」显示在玻璃浮层里（浮层宽度按折叠条件数量和类型自适应、最多不超过表单宽度）；面板里只展示未在外面出现的条件；手机端为底部筛选面板 | `fields`(`SearchField[]`)、`inline`、`loading`、`maxVisibleFields`（默认 0=纯自动按宽度） | `v-model`（整个查询条件对象）；事件 `search`、`reset` |
| `SearchFormField.vue` | 单个查询字段控件（SearchForm 内部复用，可单独用）；统一 input/select/date/daterange/tree，并给下拉/日期面板加高层级类名避免被浮层遮挡 | `field`(`SearchField`)、`modelValue` | 事件 `update:modelValue` |
| `ErpOverflowActions.vue` | 按钮太多时按宽度自动折叠，多余收进「更多」下拉（复用 ErpDropdown）；适用于工具栏和表格操作列 | `actions`(`OverflowAction[]`)、`variant`(`button`\|`link`)、`trigger`、`placement`、`gap`、`maxVisible` | 事件 `select(action)`；操作项可带 `permission` / `disabled` / `icon` / `type` / `danger` / `onClick` |
| `TreeSelect.vue` | `el-tree-select` 封装 | `data`、`checkStrictly`、`multiple`、`clearable`、`labelKey`、`childrenKey`、`nodeKey` | `v-model`（`value` / `modelValue` 二选一） |
| `FileUpload.vue` | 文件上传 | `action`（**必填**）、`limit`、`fileSize`、`accept`、`listType`、`tip` | `v-model`（`value` / `modelValue` 二选一） |
| `ExcelExportButton.vue` | 前端导出（xlsx / csv） | `columns`、`data`、`filename`、`text`、`format`(`xlsx`\|`csv`)、`sheetName`、`size`、`disabled` | 无 v-model |
| `ExcelImportButton.vue` | 导入 + 字段映射弹窗 + 模板下载 | `columns`(`{prop,label,required,type,example}`)、`accept`、`text`、`buttonType`、`loading` | 无 v-model；事件 `success`、`error`、`cancel` |
| `RichTextEditor.vue` | wangEditor v5 富文本 | `placeholder`、`height`、`disabled`、`readonly`、`mode`(`default`\|`simple`)、`toolbar` | `v-model`（HTML 字符串）；用法见 `docs/rich-text.md` |

★ **类型定义统一在 `frontend/src/components/erp/types.ts`**（纯类型文件）：
`CrudColumn`、`SearchField`、`SearchFieldOption`、`CrudColumnOption`、`OverflowAction`、`TagType`。
组件与业务页面都从这里引，保证「组件声明的类型」和「页面传的数据」是同一份契约。

★ **`SearchField.type` 只支持 `input` / `select` / `date` / `daterange` / `tree`** ——
**没有 `dict`**（模板已无字典模块）。需要下拉就把选项写进 `options`，
或自己按 `options` 渲染（可选：在 `views/<模块>/form.ts` 里维护常量）。

★ **`SearchForm` 不发请求**：查询条件回传给父组件，父组件自己调接口、再调
`CrudTable` 的 `@query` 刷新。参考 `frontend/src/views/system/user/index.vue`。

★ **自适应折叠约定**：
- `SearchForm`：默认按搜索表单实际可用宽度测量字段；放得下全部展示，放不下才出现「更多筛选」；浮层里只列被折叠的条件，列数按条件数量取 1/2/3 列，宽度不超过表单宽度。浮层基于 `GlassPopover`，已配置 `hoverGuardSelector` / `ignoreOutsideSelector` 防止浮层内下拉、日期面板被误关闭或层级被盖住。
- `ErpOverflowActions`：按容器宽度自动决定直接展示哪些按钮，其余进「更多」下拉；工具栏用 `variant="button"`，表格操作列用 `variant="link"`；操作项的 `permission` 自动走用户权限过滤。

```vue
<!-- 工具栏 -->
<erp-overflow-actions :actions="toolbarActions" trigger="hover" />
<!-- 表格操作列 -->
<erp-overflow-actions variant="link" :actions="rowActions(row)" />
```

★ **看真实的用法示例**（模板里没有组件示例页，示例在业务页里）：
`frontend/src/views/system/user/index.vue`（CrudTable + SearchForm + ErpOverflowActions +
列插槽）、`frontend/src/views/system/role/index.vue`、`frontend/src/views/system/menu/index.vue`（树形表格）。

---

## 六、Flyway 迁移怎么写

```sql
-- V6__sys_sales_order.sql
CREATE TABLE sys_sales_order (
    id            BIGSERIAL PRIMARY KEY,
    order_no     VARCHAR(64)  NOT NULL,
    partner_id    VARCHAR(64)  NOT NULL,
    order_date    DATE         NOT NULL,
    total_amount  NUMERIC(18,2) NOT NULL DEFAULT 0,
    status        VARCHAR(32)  NOT NULL,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uk_sys_sales_order_no ON sys_sales_order (order_no);
```

★ 规矩：
- **只写 `CREATE` / `ALTER`**
- 迁移文件名序号接着上一个 —— 查 `db/migration/` 里最大的 V 号
  （★ 当前最大是 **V5**（`V5__unique_local_credential_user_id.sql`，凭证 user_id 唯一约束）；
  **下一个业务模块从 V6 开始**）
- **已执行的迁移一个字都不能改**（Flyway 校验 checksum，改了启动即崩），
  要改结构就**追加新迁移**
- 版本号必须**连续**（`FlywayMigrationGuardrailTest` 会守：跳号、重号、命名不规范都直接失败）
- 需要删表时**追加新迁移**用 `DROP TABLE IF EXISTS xxx CASCADE;`
- 跑 `cd backend && ./mvnw -pl erp-app flyway:info` 可以看当前版本

★ **多租户**：领域层已有 `namespace` 概念，业务表是否需要 `tenant_id` 视模块而定，
与现有 `sys_*` 表保持一致（当前 `sys_*` 表未加 tenant_id）。

---

## 七、菜单与权限怎么加

★ **菜单是后端驱动的**：登录后前端调 `GET /api/v1/auth/menu` 拿菜单树 → 转成路由 →
`router.addRoute()` 动态注册。菜单树为空 / 接口不可用时，只加载公共页面
（首页、个人中心，由 `setPublicRoutes()` 提供），**不会回退到全量后台菜单**。

★ **前端加了页面 ≠ 有入口**。新页面必须在 `sys_menu` 表里有对应记录，
否则侧边栏不出现、直接访问也进不去。

### 走迁移加菜单（推荐，AI 交付必须走这条）

在同一个迁移里做完下面 4 步（少一步就「菜单看不到 / 按钮全灰」）：

```sql
-- 1) 菜单记录（component 路径相对 src/views，不带 .vue 后缀）
INSERT INTO sys_menu (parent_id, menu_name, menu_type, path, component, icon,
                      permission_code, order_num, visible, status, builtin)
SELECT NULL, '销售订单', 'C', '/sales-order', 'sales-order/index', 'order',
       'salesorder:list', 50, TRUE, '1', TRUE
WHERE NOT EXISTS (SELECT 1 FROM sys_menu WHERE path = '/sales-order');

-- 2) 权限码
INSERT INTO permission (code, name, group_code) VALUES
('salesorder:list',   '销售订单查询', 'salesorder'),
('salesorder:create', '销售订单新增', 'salesorder'),
('salesorder:update', '销售订单修改', 'salesorder'),
('salesorder:delete', '销售订单删除', 'salesorder')
ON CONFLICT (code) DO NOTHING;

-- 3) 把权限码授给内置角色
INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r, permission p
WHERE r.code = 'USER_ADMIN' AND p.group_code = 'salesorder'
ON CONFLICT DO NOTHING;

-- 4) 把菜单授给内置角色（漏了这条，非超管看不到入口）
INSERT INTO sys_role_menu (role_id, menu_id)
SELECT r.id, m.id FROM role r, sys_menu m
WHERE r.code = 'USER_ADMIN' AND m.path = '/sales-order'
  AND NOT EXISTS (SELECT 1 FROM sys_role_menu rm
                  WHERE rm.role_id = r.id AND rm.menu_id = m.id);
```

照抄 `V2__seed_data.sql`（权限码、菜单 + `sys_role_menu` 授权）。

★ **按钮级权限（F 类型菜单）**：`v-permissions` 引用的就是这个 `permission` 表里的 `code`。

★ **接口鉴权**：后端 `@PreAuthorize(...)` + 在
`backend/erp-auth/src/main/java/com/suesea/erp/auth/policy/RouteSecurityPolicyRegistry.java`
注册路由规则。★ **规则顺序敏感**：新规则必须排在 `"/api/v1/admin/**"` 通配规则**之前**，
否则会被抢先匹配。

### 菜单是怎么变成路由的

（`frontend/src/stores/routes.ts` 的 `setRoutesFromMenu` + `frontend/src/utils/handleRoutes.ts`
的 `convertMenuToRoutes`）

```
GET /api/v1/auth/menu（当前用户可见的 M/C 菜单树）
  → convertMenuToRoutes()  组件路径 → import.meta.glob 预编译的 loader
  → router.addRoute()
拉不到 / 返回空 / 用户没有菜单授权 → 只加载公共页面（首页、个人中心），不会回退全量后台菜单
```

- 按钮类型（F）不进路由，只做权限码
- 组件路径写错时该节点会被跳过并打 `console.error`，不会整站崩
- 菜单改了不用重新构建前端，刷新页面即可（后端下发）

---

## 八、新增业务模块必须一起做的 6 件事

★ 漏一件的结果：接口能调但页面进不去 / 菜单看不到 / 按钮全灰 / 契约测试挂。

| # | 做什么 | 落在哪 | 漏了会怎样 |
|---|---|---|---|
| 1 | 写 Flyway 迁移（版本号连续，已执行的不能改） | `backend/erp-app/src/main/resources/db/migration/V6__*.sql` | 表不存在 / 启动即崩 |
| 2 | 领域实体 + 端口（+ 状态枚举、领域服务） | `backend/erp-domain/.../domain/<模块>/` | 编译不过 |
| 3 | infra 的 JPA 实现（端口实现） | `backend/erp-infra/.../infra/jpa/<模块>JpaRepository.java` | 装配不起来 |
| 4 | AppService + Controller + DTO | `backend/erp-app/.../service/`、`.../dto/`、`.../controller/admin/` | 编译不过 |
| 5 | **菜单记录 + 权限码**（`sys_menu` / `permission` / 两张授权表） | 同一个迁移文件里 | **接口能用，但侧边栏没有入口、按钮全灰** |
| 6 | **在 `RouteSecurityPolicyRegistry` 注册新路由的鉴权规则** | `backend/erp-auth/.../policy/RouteSecurityPolicyRegistry.java` | 落到 `"/api/v1/admin/**"` 通配规则上 → **只要求登录、不校验角色** |

★ 第 5 条是最容易漏的：**菜单和权限码是元数据，不在 `contracts/openapi.yaml` 里**，
契约测试不会提醒你，必须自己写迁移。

★ 第 6 条不在迁移里，也容易忘；注册时注意**具体规则要排在通配规则之前**。

★ 前端侧对应要做的：接口封装 `frontend/src/api/<模块>.ts` + 页面
`frontend/src/views/<模块>/index.vue` + 在 `frontend/src/views/index/index.vue` 加快捷入口。

★ **新页面还要能在手机上用** —— 表格操作列别写太宽、用 `<search-form>` 组件
（别自己套 `el-row/el-col`）、弹窗宽度写 `min(560px, 92vw)`。具体写法见
[`responsive.md`](responsive.md)。

★ **写完跑一遍自检**（仓库自带，不用装任何东西）：

```bash
bash frontend/mobile-check.sh          # 全量：所有页面 × 375/390/768/1440
bash frontend/mobile-check.sh --quick  # 迭代用：只查 375 和 1440，快一半
```

页面是**自动发现**的 —— 第 5 条插进 `sys_menu` 的菜单记录（`menuType=C`）就是被检查的页面，
**新页面不用改任何脚本或清单**。报告在 `frontend/mobile-check-output/<页面名>/report.md`。

⚠️ 自检是**手动跑的，不是门禁** —— CI 不会替你拦，跑不跑是你自己的事。

---

## 九、契约机制（★ 改接口就必须改契约）

`contracts/openapi.yaml` 是**自动生成**的 —— 来源是后端 Controller 与 DTO
（`scripts/gen-contract.py` 扫 `backend/erp-app/src/main/java/com/suesea/erp/controller`
和 `.../dto`）。**它不是手写的**，也**不允许手改**。

### 加了 / 改了任何后端接口之后

```bash
python3 scripts/gen-contract.py           # ★ 重新生成契约（必做）
python3 scripts/gen-contract.py --check   # 只检查是否漂移
bash scripts/contract-check.sh            # 漂移检查 + 跑契约测试
```

★ **为什么必须重新生成**：契约测试 `OpenApiContractTest` 做**双向比对** ——
「契约里有、Controller 里没有」和「Controller 里有、契约里没有」**都会失败**。
所以只改后端不重新生成，契约测试一定挂。

★ **pre-push hook 会拦**：仓库装了 `.githooks/pre-push`（`git config core.hooksPath=.githooks`），
推送前自动跑 `bash scripts/quality-gate.sh --fast`，**不过就推不上去**。

★ 门禁的完整说明（每道查什么、阈值、怎么配 CI）见 **[quality-gate.md](quality-gate.md)**，
这里不重复。新增代码记得配套写单测（测试放 `backend/erp-app/src/test/`）。

---

## 十、和 AI 协作的规矩

### 让 AI 加模块时怎么说

> 「在 ERP 项目里加一个订单模块。字段：单号、客户、下单日期、总金额、状态。
> 明细行：商品、数量、单价、金额。状态流转：草稿→已提交→已审核→已生效→已作废。
> 先读 docs/extend.md 了解约定。」

### AI 必须遵守的

1. **先读 `docs/extend.md`**
2. **照抄现有的 `sys_*` 模块写法** —— 找 `SysMenuService` / `SysMenuController`，
   照它的结构写，不要自创风格
3. **必须带测试** —— 单元测试放 `backend/erp-app/src/test/`
4. **迁移脚本序号不能重、不能跳号** —— 先查 `db/migration/` 最大 V 号（当前 V5，下一个 V6）
5. **不加新依赖** —— 需要新依赖先问
6. **前端用 Pinia + TypeScript** —— 不要引入别的状态管理库，不要新写 `.js`
7. **复用 `frontend/src/components/erp/` 的通用组件** —— 不要重写 CRUD 表格
8. **别引用不存在的模块** —— 字典/参数/公告/部门岗位/主数据/单据引擎/审批流都已移除，
   模板里**没有**示例页、组件示例页、代码生成器
9. **改了后端接口就重新生成契约** —— `python3 scripts/gen-contract.py`
10. **菜单和权限码要写迁移** —— 否则页面没有入口
11. **只改 `docs/extend.md`** —— 不要顺手改 README 或别的文档

### AI 交付后要跑的检查

```bash
python3 scripts/gen-contract.py           # ★ 改了接口必须重新生成契约
bash scripts/contract-check.sh            # 契约漂移检查 + 契约测试
cd backend && ./mvnw -q test              # 后端单测
cd frontend && pnpm test && pnpm build    # 前端单测（Vitest）+ 构建
bash scripts/quality-gate.sh --fast       # 质量门禁（pre-push 也会跑它）
bash scripts/verify.sh                    # 全量验收：编译+测试+迁移+关键表+接口+前端构建
```

★ 最后一步：**浏览器逐页实测**（菜单是否出现、路由是否能跳、按钮权限是否生效、
翻页/查询是否正确）—— 脚本替代不了人眼。

---

## 十一、常见坑

★ **完整的坑清单在 [`../backend/AGENTS.md`](../backend/AGENTS.md) 第八节**，
前端的在 [`../frontend/AGENTS.md`](../frontend/AGENTS.md)——
那边是「不可协商的规则 + 每个坑的成因」，这里不重复。

最常撞的三个：

| 坑 | 怎么避免 |
|---|---|
| 页面写完了侧边栏没有入口 | `sys_menu` + `sys_role_menu` 都要插记录 |
| 权限码写了但按钮全灰 | `permission` 插了没授给角色 → 补 `role_permission` |
| 加了接口忘了契约 | `python3 scripts/gen-contract.py` |
