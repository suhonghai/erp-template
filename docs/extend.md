# 二次开发指南 —— 怎么加一个业务模块

> ★ **这份文档 AI 也要读**。让 AI 加模块前先读它，产出的代码才会跟现有架构一致。
>
> 目标读者：开发者 / AI Agent
>
> 文档同步时间：2026-12-04（对应 P0-b：系统底座模块 + Pinia + TypeScript 改造后）

---

## 零、先记住三条铁律

1. **不新建 Maven 模块** —— 七模块结构已定（`app / domain / infra / auth / search / storage / notification`），
   新功能放进对应模块，不另起炉灶
2. **domain 不依赖 infra / storage** —— 依赖倒置：端口接口定义在 domain，实现在 infra
3. **不自己发明权限体系** —— 后端用 `@PreAuthorize("hasAnyRole('USER_ADMIN','SUPER_ADMIN')")` +
   `RouteSecurityPolicyRegistry` 集中声明路由；前端用既有的 `v-permissions` 指令控制按钮显隐

违反这三条，代码会越走越偏，后面没人敢动。

---

## 一、一个业务模块由什么组成

以「订单」为例，前后端各 6 块：

### 后端

| # | 位置 | 内容 |
|---|---|---|
| 1 | `backend/skillhub-domain/src/main/java/com/iflytek/skillhub/domain/<模块>/` | 领域实体、状态枚举、repository 端口接口 |
| 2 | `backend/skillhub-infra/src/main/java/com/iflytek/skillhub/infra/jpa/` | 端口的 JPA 实现（`Sys<模块>JpaRepository.java`） |
| 3 | `backend/skillhub-app/src/main/java/com/iflytek/skillhub/controller/admin/` | 管理端 Controller（只做参数校验与响应封装） |
| 4 | `backend/skillhub-app/src/main/java/com/iflytek/skillhub/service/` | AppService（用例编排，「这个端点做什么」） |
| 5 | `backend/skillhub-app/src/main/java/com/iflytek/skillhub/dto/` | 请求/响应 DTO（record，字段 camelCase） |
| 6 | `backend/skillhub-app/src/main/resources/db/migration/` | Flyway 迁移 `V{下一个序号}__{描述}.sql` |

★ **照抄现有的系统管理模块**：字典 `SysDictService` / 参数 `SysConfigService` /
公告 `SysNoticeService` / 部门岗位 `SysOrgService` —— 它们的分层、命名、响应包装就是模板。

### 前端

| # | 位置 | 内容 |
|---|---|---|
| 1 | `frontend/src/api/<模块>.ts` | 接口封装 |
| 2 | `frontend/src/views/<模块>/index.vue` | 列表页（查询区 + 表格 + 分页 + 弹窗编辑） |
| 3 | `frontend/src/views/<模块>/components/` | 表单弹窗、详情抽屉 |
| 4 | `frontend/src/views/<模块>/form.ts` | 表单字段定义 |
| 5 | `frontend/src/router/index.js` | 菜单与路由（**本地静态路由**，见下方铁律补充） |
| 6 | `frontend/src/views/index/index.vue` | 在 ERP 欢迎页加该模块的快捷入口 |

★ **不要重写表格/查询区**：直接用现成的通用组件

| 组件 | 作用 |
|---|---|
| `src/components/erp/CrudTable.vue` | 表格 + 分页 + 加载态 + 空态 + 列插槽 |
| `src/components/erp/SearchForm.vue` | 查询区（input / select / date / daterange / dict / tree） |
| `src/components/erp/DictSelect.vue` | 字典下拉（走 by-type 接口） |
| `src/components/erp/TreeSelect.vue` | 树选择 |
| `src/components/erp/FileUpload.vue` | 文件上传 |
| `src/components/erp/ExcelExportButton.vue` | CSV 导出（纯 Blob，无第三方依赖） |

---

## 二、命名约定

| 东西 | 约定 | 例 |
|---|---|---|
| Flyway 迁移 | `V{序号}__{snake_case 描述}.sql` | `V71__sales_order_tables.sql` |
| 领域包 | 小写单数 | `salesorder` |
| 实体类 | `Sys<名>.java` | `SysSalesOrder.java` |
| 状态枚举 | `<名>Status.java` | `SalesOrderStatus.java` |
| repository | `<名>JpaRepository.java` | `SysSalesOrderJpaRepository.java` |
| Service | `Sys<名>Service.java` | `SysSalesOrderService.java` |
| Controller | `Sys<名>Controller.java` | `SysSalesOrderController.java` |
| DTO | `<名>Request.java` / `<名>Response.java` | `SysSalesOrderRequest.java` |
| 前端 API | `<模块>.ts` | `sales-order.ts` |
| 前端页面目录 | kebab-case | `sales-order/` |

★ **数据库表名统一 `sys_` 前缀**（`sys_dict_type` / `sys_config` / `sys_notice` / `sys_dept` / `sys_post`）。

---

## 三、通用单据的标准结构

所有业务单据（订单/采购单/出入库单…）共用同一套骨架 —— **不要自创**：

### 单据头

```
单号（按编码规则生成）· 客户/供应商 · 单据日期 · 金额合计 · 状态 · 备注
```

### 明细行

```
商品 · 数量 · 单价 · 金额 · 税率 · 折扣
```

### 状态机

```
草稿 → 已提交 → 审核中 → 已审核 → 已生效 → 已作废
```

★ 状态迁移**必须**在领域服务里做（`xxxService.changeStatus(...)`），
Controller 里不许直接改状态字段。

### 台账

每个业务动作写一条台账记录，报表只读台账 —— 不要让报表去 JOIN 业务表算。

---

## 四、金额与数量怎么算

★ **在领域层算，不在 SQL 里算**，也不在前端算。

- 精度统一：金额 2 位小数，数量 3 位小数
- 舍入统一：`BigDecimal` + `RoundingMode.HALF_UP`
- 折扣、税率的行金额计算放在领域服务

---

## 五、库存扣减与回滚

审核生效时扣减库存，作废时回滚 —— **必须幂等**（用 `X-Request-Id` + 幂等表，
机制已内置，直接用 `IdempotencyInterceptor`）。

扣减与回滚放在**同一个领域服务**里，不要拆到两个地方。

---

## 六、前端约定（★ Pinia + TypeScript）

### 状态管理：Pinia（不是 Vuex）

```ts
import { useUserStore } from '@/stores/user'

const userStore = useUserStore()
userStore.username          // userId
userStore.userInfo?.displayName
userStore.userInfo?.platformRoles
userStore.permissions
```

★ **不要用 `this.$store` / `useStore() from 'vuex'`** —— Vuex 已整体移除。
Options API 组件里这样拿：

```js
setup() {
  const settingsStore = useSettingsStore()
  return { settingsStore }
}
```

★ Pinia 有个坑：**不要把 store 直接解构**（`const { isTabs } = settingsStore` 会丢响应性），
要么整体用 `settingsStore.isTabs`，要么用 `storeToRefs`。

### 语言：TypeScript

- `src/` 下**只有 `.ts`**，没有 `.js`（`tsconfig.json` 已开 `allowJs` 兜底，但别新增 `.js`）
- Vue 单文件组件用 `<script setup lang="ts">`
- 类型不确定时用 `any` + 注释，**不要为了写类型而重写逻辑**
- `import pkg from '../../../package.json'` 需要 `resolveJsonModule: true`（已配）

### 接口调用

```ts
import request from '@/utils/request'

// ★ baseURL 已经是 /api，这里只写 /v1/... 这一段
export function getList(params: any) {
  return request({ url: '/v1/admin/xxx', method: 'get', params })
}
```

★ **鉴权是 Spring Session + Cookie，登录响应里没有 token**。别自己加 token 逻辑。

★ **分页页码**：后端是 **0-based**（`PageRequest.of(page, size)`），前端 `el-pagination` 是 1-based。
`src/api/system.ts` 的 `toPageParams()` 已做换算，照抄它。

★ **`status` 字段的取值**：`sys_*` 模块统一用 `"1"`=启用 / `"0"`=停用，
集中在 `src/views/system/constants.ts` 的 `STATUS_OPTIONS`。

### ★ 一个会静默丢字段的坑（已修，别改回去）

`src/utils/request.ts` 原来有 `pickBy(config.data, identity)` —— 它会把值为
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
- 新增权限码要写迁移（`INSERT INTO permission ...` + 授给内置角色），照抄 V50

### 附件上传（模板已内置）

| 端 | 说明 |
|---|---|
| `POST /api/v1/attachments` | multipart 字段名 `file`，返回 `{ id, name, url, contentType, size }` |
| `GET /api/v1/attachments/{id}` | 同源下载，浏览器自动带 Session Cookie |
| 前端 | `<file-upload v-model="url" action="/api/v1/attachments" />`（组件已开 `with-credentials`） |
| 存储 | 二进制走 `ObjectStorageService`（默认本地磁盘，配了 S3 走 S3），元数据存 `sys_attachment` |

### 公共组件示例页

开发新页面前先打开 `/components/erp`（侧边栏「组件示例」）：
CrudTable / SearchForm / DictSelect / TreeSelect / FileUpload / ExcelExportButton
都有可运行 demo、属性说明和可复制代码，还有页面权限、按钮权限的写法示例。

---

## 七、Flyway 迁移怎么写

```sql
-- V71__sales_order_tables.sql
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

CREATE INDEX idx_sys_sales_order_no ON sys_sales_order (order_no);
CREATE UNIQUE INDEX uk_sys_sales_order_no ON sys_sales_order (order_no);
```

★ 规矩：
- **只写 `CREATE` / `ALTER`**
- 迁移文件名序号接着上一个 —— 查 `db/migration/` 里最大的 V 号
  （★ 当前最大是 **V76**（开发者工具菜单）；V49 删 skill 遗留表，V52 附件表，
  V53 常用字典，V55–V74 菜单/单据/审批/主数据，V75 种子审批模板。下一个业务模块从 **V77** 开始）
- 需要删表时**追加新迁移**用 `DROP TABLE IF EXISTS xxx CASCADE;`，
  **绝不改写历史迁移**（Flyway 校验 checksum，改了就启动即崩）
- 跑 `cd backend && ./mvnw -pl skillhub-app flyway:info` 可以看当前版本

★ **多租户**：领域层已有 `namespace` 概念，业务表是否需要 `tenant_id` 视模块而定，
与现有 `sys_*` 表保持一致（当前 `sys_*` 表未加 tenant_id）。

---

## 八、菜单与权限怎么加

★ **菜单已经入库，路由由后端菜单驱动**（`sys_menu` + `sys_role_menu`），
但**前端仍保留一份静态路由作为兜底**。两条路都要维护，加页面时：

1. **静态路由**（兜底）：在 `src/router/index.js` 的 `asyncRoutes` 里加路由，`meta` 必须带 `title`
2. **菜单表**（正常路径）：在「系统管理 → 菜单管理」里加一条菜单，填
   `菜单名称 / 类型 / 路由路径 / 组件路径（相对 src/views，如 system/user/index）/ 图标 / 权限标识`
3. 在「角色权限 → 分配菜单」里把新菜单授给对应角色，否则登录后看不到
4. 按钮级权限：后端 `permission` 表加权限码 → `v-permissions` 引用同一个码
5. 后端接口用 `@PreAuthorize(...)` 保护，并在 `RouteSecurityPolicyRegistry` 里注册路由

**菜单是怎么变成路由的**（`src/stores/routes.ts` 的 `setRoutesFromMenu` + `src/utils/handleRoutes.ts` 的 `convertMenuToRoutes`）：

```
GET /api/v1/auth/menu（当前用户可见的 M/C 菜单树）
  → convertMenuToRoutes()  组件路径 → import.meta.glob 预编译的 loader
  → router.addRoute()
拉不到 / 返回空 → 回退静态 asyncRoutes（不会白屏）
```

- 按钮类型（F）不进路由，只做权限码
- 组件路径写错时该节点会被跳过并打 `console.error`，不会整站崩
- 菜单改了不用重新构建前端，刷新页面即可（后端下发）

---

## 九、内置业务模块怎么复用

模板已经内置三块业务地基（主数据 / 通用单据 / 审批流）和一个代码生成器。
**加业务时优先在它们上面组合，不要再造一套。**

### 9.1 主数据（`sys_md_*`）

| 表 | 内容 |
|---|---|
| `sys_md_partner` | 客户 / 供应商（`partner_type` = C / S / B） |
| `sys_md_item` | 商品 / 物料（分类、单位、规格、税率、条码、参考价） |
| `sys_md_warehouse` | 仓库 |
| `sys_md_unit` | 计量单位 |
| `sys_md_currency` | 币种（含汇率） |

- 前端 5 个页面都是**配置式**的：共用 `views/masterdata/components/MasterDataCrud.vue`，
  只传 `permission-prefix / search-fields / columns / form-fields / api / rules`
- 新增一类主数据：照抄 `MasterDataUnitController` + `MasterDataService` 的写法，
  前端写一个 40 行的配置文件即可（参考 `views/masterdata/unit/index.vue`）
- **删除有引用检查**（`MasterDataReferenceChecker`）：被单据引用的商品/客户不能删，
  返回 400 而不是数据库外键报错
- 种子数据在 `V73__seed_master_data.sql`，clone 下来就有东西可选

### 9.2 通用单据引擎

| 表 | 作用 |
|---|---|
| `sys_document` | 单据头：单号、类型、日期、往来单位、合计/税额、状态 |
| `sys_document_item` | 明细行：行号、商品、数量、单价、税率、折扣、行金额 |
| `sys_document_log` | 台账：CREATE / AMEND / SUBMIT / APPROVE / REJECT / VOID，含前后状态 |
| `sys_document_sequence` | 编号规则：前缀 + 日期格式 + 流水长度 + 重置周期 |

**状态机**（`SysDocumentStatus`，只在领域服务里迁移，Controller 不许直接改 `status`）：

```
DRAFT ──submit──> SUBMITTED ──startReview──> APPROVING ──approve──> APPROVED ──effective──> EFFECTIVE
  │                   │                          │
  └──delete──> (仅草稿可删) └────────void────────┴──> VOIDED
```

对应接口：`POST /documents/{id}/submit | start-review | approve | reject | effective | void`，
每个动作都会写一条 `sys_document_log`（`SysDocumentAction`：
CREATE / AMEND / SUBMIT / START_REVIEW / APPROVE / REJECT / EFFECTIVE / VOID）。

**金额规则**（`domain/document/DocumentAmountCalculator`，纯函数，有单测）：

- 数量 3 位小数、单价/金额 2 位、税率/折扣 4 位，统一 `HALF_UP`
- 行金额 = 数量 × 单价 × **折扣系数**（`1` = 不打折，`0.9` = 九折；传 `0` 会算出 0 元）
- 行税额 = 行金额 × 税率；单据合计 = 各行金额之和

**加一种单据类型**（如 `SALES_ORDER`）不需要改引擎：

1. 在「单据管理 → 编号规则」加一条 `doc_type` 规则（如 `SO` + `yyyyMMdd` + 4 位）
2. 需要审批就在「审批流 → 流程模板」加模板，`docType` 填同一个字符串
3. 前端列表页按 `docType` 过滤即可；只有**要加字段**时才动表结构

### 9.3 审批流引擎

| 表 | 作用 |
|---|---|
| `sys_approval_template` | 模板：编码、名称、适用 `doc_type`、状态 |
| `sys_approval_node` | 节点：顺序、审批角色（`approver_role`）、类型（APPROVAL / COPY） |
| `sys_approval_instance` | 实例：当前节点、状态（PENDING / APPROVED / REJECTED / CANCELED） |
| `sys_approval_record` | 审批记录：谁在什么时间对哪个节点做了什么动作 + 意见 |

- 流程模型是**串行按角色审批**：按 `node_order` 依次推进，当前节点有该角色的人就能审
- `COPY` 节点只抄送、不阻塞流程
- 通过最后一个节点后，`ApprovalService` 回调 `DocumentService.changeStatus(...)` 回写单据状态并记台账
- 待办接口 `GET /api/v1/admin/approval-tasks` 按当前用户角色过滤，前端页面「审批流 → 我的待办」
- 种子模板：`V75__seed_approval_templates.sql`（销售订单 / 采购订单，超级管理员审批）

### 9.4 代码生成器

侧边栏「工具 → 代码生成器」（`/tools/codegen`），**纯前端生成、不写库**：

1. 填模块名、表名、实体名、菜单标题
2. 加字段（类型 / 必填 / 列表显示 / 查询条件）
3. 生成后按 tab 看：SQL 迁移、实体类（domain）、仓储实现（infra）、DTO、Service、
   Controller、前端 API、Pinia Store、前端页面、路由片段
4. 单文件下载（不引 zip 依赖）

★ 生成的只是**骨架**：权限码、唯一性校验、关联查询、枚举取值都要自己补。
生成完记得按第九节的规矩补测试。

### 9.5 Excel 导入导出

- 实现在 `frontend/src/utils/xlsx.ts`，`import("xlsx")` **动态加载**（不进首屏 chunk）
- `ExcelExportButton`：`columns` 直接用 CrudTable 的列定义，`data` 传当前页或全量
- `ExcelImportButton`：读 `.xlsx / .xls / .csv` 成二维数组（第一行是表头），校验自己写
- 后端不解析 Excel（避免引入 POI），导入统一在前端解析后走 JSON 接口

---

## 十、和 AI 协作的规矩

### 让 AI 加模块时怎么说

> 「在 ERP 项目里加一个订单模块。字段：单号、客户、下单日期、总金额、状态。
> 明细行：商品、数量、单价、金额。状态流转：草稿→已提交→已审核→已生效→已作废。
> 先读 docs/extend.md 了解约定。」

### AI 必须遵守的

1. **先读 `docs/extend.md`**
2. **照抄现有的 `sys_*` 模块写法** —— 找 `SysDictService` / `SysConfigService`，
   照它的结构写，不要自创风格
3. **必须带测试** —— 单元测试放 `backend/skillhub-app/src/test/`
4. **迁移脚本序号不能重** —— 先查 `db/migration/` 最大 V 号
5. **不加新依赖** —— 需要新依赖先问
6. **前端用 Pinia + TypeScript** —— 不要写 Vuex，不要写 `.js`
7. **复用 `src/components/erp/` 的通用组件** —— 不要重写 CRUD 表格

### AI 交付后要跑的检查

```bash
cd backend && ./mvnw -q test     # 后端单测
cd frontend && pnpm build        # 前端构建（这轮没有前端测试框架）
bash scripts/verify.sh           # 全量验收：编译+测试+迁移+关键表+接口+前端构建
```

---

## 十一、常见坑

| 坑 | 怎么避免 |
|---|---|
| Controller 里写业务逻辑 | Controller 只做参数校验与响应封装，业务在 Service |
| 状态被直接改 | 状态迁移只能走领域服务 |
| domain 依赖了 infra | 端口接口放 domain，实现放 infra |
| 前端自己造权限判断 | 用 `v-permissions` + 后端 `@PreAuthorize` |
| 迁移脚本重号 | 先查 `db/migration/` 最大 V 号 |
| 金额用 double | 用 `BigDecimal` |
| 库存扣减不幂等 | 走 `IdempotencyInterceptor` |
| 分页页码差 1 | 后端 0-based，前端 1-based，用 `toPageParams()` 换算 |
| 提交表单时 0 值丢失 | `request.ts` 里别用 `pickBy` |
| Pinia store 解构丢响应性 | 整体用 `store.xxx` 或 `storeToRefs` |
| 路由组件用变量式 import | Vite 无法静态分析，用 `import.meta.glob` |
