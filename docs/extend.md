# 二次开发指南 —— 怎么加一个业务模块

> ★ **这份文档 AI 也要读**。让 AI 加模块前先读它，产出的代码才会跟现有架构一致。
>
> 目标读者：开发者 / AI Agent

---

## 零、先记住三条铁律

1. **不新建 Maven 模块** —— 七模块结构已定（`app / domain / infra / auth / search / storage / notification`），
   新功能放进对应模块，不另起炉灶
2. **domain 不依赖 infra / storage** —— 依赖倒置：端口接口定义在 domain，实现在 infra
3. **不自己发明权限体系** —— 权限码写进 `permission` 表，前端用既有的 `v-permissions` 指令，
   菜单走既有的后端动态路由

违反这三条，代码会越走越偏，后面没人敢动。

---

## 一、一个业务模块由什么组成

以「订单」为例，前后端各 6 块：

### 后端

| # | 位置 | 内容 |
|---|---|---|
| 1 | `backend/skillhub-domain/src/main/java/com/iflytek/skillhub/domain/<模块>/` | 领域聚合、状态枚举、repository **端口接口**、领域服务 |
| 2 | `backend/skillhub-infra/src/main/java/com/iflytek/skillhub/infra/jpa/` | 端口的 JPA 实现（`Jpa<模块>RepositoryAdapter`） |
| 3 | `backend/skillhub-app/src/main/java/com/iflytek/skillhub/controller/portal/` | Controller（只做参数校验与响应封装） |
| 4 | `backend/skillhub-app/src/main/java/com/iflytek/skillhub/service/` | AppService（用例编排，「这个端点做什么」） |
| 5 | `backend/skillhub-app/src/main/java/com/iflytek/skillhub/dto/` | 请求/响应 DTO |
| 6 | `backend/skillhub-app/src/main/resources/db/migration/` | Flyway 迁移 `V{下一个序号}__{描述}.sql` |

### 前端

| # | 位置 | 内容 |
|---|---|---|
| 1 | `frontend/src/api/<模块>.ts` | 接口封装 |
| 2 | `frontend/src/views/<模块>/index.vue` | 列表页（查询区 + 表格 + 分页 + 弹窗编辑） |
| 3 | `frontend/src/views/<模块>/components/` | 表单弹窗、详情抽屉 |
| 4 | `frontend/src/views/<模块>/form.ts` | 表单字段定义 |
| 5 | 权限码 | 后端下发，菜单走动态路由 |
| 6 | `frontend/src/views/dashboard/` | 在欢迎页加该模块的统计卡片 |

---

## 二、命名约定

| 东西 | 约定 | 例 |
|---|---|---|
| Flyway 迁移 | `V{序号}__{snake_case 描述}.sql` | `V44__sales_order_tables.sql` |
| 领域包 | 小写单数 | `salesorder` |
| 聚合类 | `<名>.java` | `SalesOrder.java` |
| 状态枚举 | `<名>Status.java` | `SalesOrderStatus.java` |
| repository 端口 | `<名>Repository.java` | `SalesOrderRepository.java` |
| 端口实现 | `Jpa<名>RepositoryAdapter.java` | `JpaSalesOrderRepositoryAdapter.java` |
| AppService | `<名>AppService.java` | `SalesOrderAppService.java` |
| Controller | `<名>Controller.java` | `SalesOrderController.java` |
| 前端 API | `<模块>.ts` | `sales-order.ts` |
| 前端页面目录 | kebab-case | `sales-order/` |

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

## 六、Flyway 迁移怎么写

```sql
-- V44__sales_order_tables.sql
CREATE TABLE sales_order (
    id            BIGSERIAL PRIMARY KEY,
    tenant_id     BIGINT       NOT NULL,
    order_no      VARCHAR(64)  NOT NULL,
    partner_id    BIGINT       NOT NULL,
    order_date    DATE         NOT NULL,
    total_amount  NUMERIC(18,2) NOT NULL DEFAULT 0,
    status        VARCHAR(32)  NOT NULL,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ★ 多租户：每个业务表都要有 tenant_id，并建索引
CREATE INDEX idx_sales_order_tenant_id ON sales_order (tenant_id);
-- 唯一约束防重复提交
CREATE UNIQUE INDEX uk_sales_order_no ON sales_order (tenant_id, order_no);
```

★ 规矩：
- 只写 `CREATE` / `ALTER`，**不写 `DROP`**（Flyway 迁移一旦执行不可逆）
- 多租户表**必须有 `tenant_id`** 且建索引
- 迁移文件名序号接着上一个（查 `db/migration/` 里最大的 V 号）
- 跑 `mvn -pl skillhub-app flyway:info` 可以看当前版本

---

## 七、和 AI 协作的规矩

### 让 AI 加模块时怎么说

> 「在 ERP 项目里加一个订单模块。字段：单号、客户、下单日期、总金额、状态。
> 明细行：商品、数量、单价、金额。状态流转：草稿→已提交→已审核→已生效→已作废。
> 先读 docs/extend.md 了解约定。」

### AI 必须遵守的

1. **先读 `docs/extend.md`**
2. **照抄现有模块的写法** —— 找 `domain/` 下最像的模块（如 `namespace` 或 `label`），
   照它的结构写，不要自创风格
3. **必须带测试** —— 单元测试放 `backend/skillhub-app/src/test/`，
   前端测试放 `frontend/src/**/*.test.ts`
4. **迁移脚本序号不能重** —— 先查已有的最大 V 号
5. **不加新依赖** —— 需要新依赖先问

### AI 交付后要跑的检查

```bash
cd backend && ./mvnw -q test          # 后端单测
cd frontend && pnpm test              # 前端单测（如果有）
```

---

## 八、常见坑

| 坑 | 怎么避免 |
|---|---|
| 忘记加 `tenant_id` | 新表建完立刻检查索引 |
| Controller 里写业务逻辑 | Controller 只做参数校验与响应封装，业务在 AppService |
| 状态被直接改 | 状态迁移只能走领域服务 |
| domain 依赖了 infra | 端口接口放 domain，实现放 infra |
| 前端自己造权限判断 | 用既有的 `v-permissions` + 后端动态路由 |
| 迁移脚本重号 | 先查 `db/migration/` 最大 V 号 |
| 金额用 double | 用 `BigDecimal` |
| 库存扣减不幂等 | 走 `IdempotencyInterceptor` |
