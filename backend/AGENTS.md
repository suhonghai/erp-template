# Erp 后端 —— AGENTS.md

> ⚠️ 本文件在**子目录**里，Claude Code 不会自动加载（只加载 cwd 及其上方的指令文件）。
> 改 `backend` 之前请手动读本文件。

> **目标读者：在本仓库继续开发的 AI Agent。**
> 这份文档只写「你 grep 不到、但踩过坑才知道」的东西。
> 目录里有哪些类、包里有哪些方法 —— 那是 IDE 和 `grep` 的活，别在这儿翻。
>
> 配套文档：`../docs/extend.md`（怎么加一个业务模块）、`../README.md`（部署）。

---

## 一、技术栈速查

| 层 | 选型 |
|---|---|
| 后端 | Spring Boot **4.2.1**（Spring Framework 7 + Spring Security 7）/ Java **21** / Maven 多模块（**7 个**） |
| 持久化 | PostgreSQL **16** + JPA（Hibernate，`ddl-auto=validate`）+ **Flyway** |
| 缓存/会话 | Redis **7** + Redisson；`spring-session-data-redis`（会话存 Redis） |
| 鉴权 | **Spring Session + Cookie**（浏览器登录**没有 token**）+ **Spring Security 7**；RBAC + 路由安全策略注册表（使用 `PathPatternRequestMatcher`） |
| 接口文档 | springdoc-openapi **3.3.0**（Boot 4 兼容线；`/v3/api-docs`、`/swagger-ui`） |
| 前端 | Vue **3.5** + Element Plus **2.14** + Vite **7** + **Pinia 4** + TypeScript 5.6 + vue-router 5 |
| 前端测试 | Vitest 5 + @vue/test-utils + jsdom |
| 部署 | Docker Compose + **宿主机 Nginx** + **容器化 certbot**（webroot 模式，证书落宿主机） |

★ `frontend/` 在**仓库根目录**（`../frontend`），跟后端**同一个仓库**一起提交 —— 它不是 submodule。
改前端和改后端可以在同一次提交里完成。

★ **Boot 4 模块拆分提醒**（2026-12-23 从 3.5.16 升级到 4.2.1 后）：
- `RestClient.Builder` 自动配置在 `spring-boot-starter-restclient`（`erp-auth` 已引入）
- `WebClient` / `WebClientCustomizer` 在 `spring-boot-starter-webclient`（`erp-infra` 已引入，不再用 `spring-boot-starter-webflux`）
- 代码仍使用 Jackson 2 的 `com.fasterxml.jackson.databind.ObjectMapper`，靠 `spring-boot-jackson2` 保留自动配置（Boot 4 默认是 Jackson 3）
- 测试切片拆成独立模块：`spring-boot-webmvc-test`（新的 `AutoConfigureMockMvc` 包名）/ `spring-boot-data-jpa-test`；`@MockBean` 已移除，改用 `@MockitoBean`
- Spring Security 7 移除了 `AntPathRequestMatcher`，路由规则改用 `PathPatternRequestMatcher.pathPattern(...)`
- Spring Session Redis 自动配置在 `spring-boot-starter-session-data-redis`（`erp-app` 已引入）；只引 `spring-session-data-redis` 不会启用 Redis 会话，会退回 Tomcat `JSESSIONID`


---

## 二、目录地图

```
backend/
├── pom.xml                 父 POM：模块清单 + JaCoCo(0.8.12) / PIT(1.16.1) 插件管理
├── Makefile                ★ 已过时，见「常见坑」第 9 条 —— 别用
├── erp-app/                可执行应用（唯一有 SpringBootApplication 的模块）
│   └── src/main/
│       ├── java/com/suesea/erp/
│       │   ├── controller/        HTTP 端点（只做校验 + 响应封装）
│       │   │   ├── admin/         /api/v1/admin/**  管理端
│       │   │   └── portal/        /api/v1/** + /api/web/**  用户端
│       │   ├── service/           AppService：用例编排（一个端点 = 一个方法）
│       │   ├── dto/                请求/响应 record（camelCase 字段）
│       │   ├── exception/          统一异常 + GlobalExceptionHandler
│       │   ├── filter/             AuthContext / RequestId / Idempotency / 日志
│       │   ├── config/             装配（DomainBeanConfig 提供 UTC Clock）
│       │   ├── ratelimit/          滑动窗口限流（Redis / 内存两种实现）
│       │   ├── security/           入口点 / 拒绝处理器 / 失败节流
│       │   ├── metrics/            Micrometer 指标
│       │   ├── bootstrap/          管理员初始化 / 本地开发数据
│       │   ├── task/               定时任务（幂等记录清理）
│       │   ├── repository/         查询型仓储（复杂 JPQL/SQL 放这）
│       │   └── listener/           事件监听（目前只有占位 package-info）
│       └── resources/
│           ├── application.yml     主配置（端口/PG/Redis/会话/存储/搜索/限流）
│           ├── application-local.yml
│           ├── messages.properties / messages_zh.properties   国际化文案
│           └── db/migration/       ★ Flyway 迁移（V1 基线 + V2 种子 + V3 首页合并 + V4 唯一约束 + V5 凭证唯一约束，见硬约束 1）
├── erp-domain/             领域层：实体 + 状态枚举 + **仓储端口接口** + 领域服务
├── erp-auth/               认证授权：local / oauth / device / session / rbac / policy / token
├── erp-infra/              基础设施：jpa（端口实现）+ http（WebClient 封装，Boot 4 用 spring-boot-starter-webclient）
├── erp-search/             搜索：**只有骨架**（分词器 + 哈希 embedding + 端口接口），暂无端点
├── erp-storage/            对象存储：本地磁盘 / S3 双实现
└── erp-notification/       通知：领域模型 + 派发 + SSE（`SseEmitterManager`）
```

包名统一 `com.suesea.erp.*`：`.domain` `.auth` `.infra` `.search` `.storage` `.notification`
`.dto` `.service` `.controller` `.filter` `.config` `.exception` `.metrics` `.bootstrap`
`.task` `.repository`。
★ `.time` **只存在于测试代码**（`erp-app/src/test/.../time/BackendTimeGuardrailTest.java`），
主代码里没有这个包 —— 别去 `com.suesea.erp.time` 找东西。

---

## 三、分层与依赖方向

```
erp-app ──→ erp-domain, erp-auth, erp-infra, erp-search, erp-notification
              （erp-storage 是**传递依赖**：domain 依赖它，app 未直接声明）
erp-auth ──────→ erp-domain
erp-infra ─────→ erp-domain, erp-notification
erp-search ────→ erp-domain, erp-infra        ← 注意：search 也依赖 infra
erp-notification → erp-domain
erp-storage ───→ （无内部依赖，只依赖 AWS SDK / snakeyaml）
```

**依赖倒置**：领域层定义**端口接口**（`XxxRepository`），基础设施层提供实现
（`XxxJpaRepository extends JpaRepository<...>, XxxRepository`）。
`erp-domain` **不依赖** `erp-infra`；`erp-app` 的组件扫描根包是 `com.suesea.erp`，
所以各模块的 `@Entity` / `@Repository` 都被同一个 Spring 上下文扫到，不需要额外 `@EntityScan`。

★ **已知历史债**：`erp-domain/pom.xml` 里声明了 `erp-storage` 依赖（compile 作用域），
但 domain 里**没有任何源码 import 它**。这是残留，不是设计意图。
新代码**禁止**在 domain 里引用 `com.suesea.erp.storage.*`；顺手可以把这个依赖项删掉。

---

## 四、命名与编码约定

| 对象 | 规则 | 例子 |
|---|---|---|
| 实体 | 表名 `sys_*`，类名 `Sys*`，字段 camelCase，列名 snake_case | `SysMenu` → `sys_menu` |
| 端口接口 | `XxxRepository`（放 domain） | `SysMenuRepository` |
| 端口实现 | `XxxJpaRepository`（放 infra/jpa） | `SysMenuJpaRepository` |
| 用例编排 | `XxxAppService`（放 app/service） | `AdminUserAppService` |
| DTO | 全部 `record`，放 app/dto，字段 camelCase | `SysRoleRequest` |
| 端点 | `XxxController extends BaseApiController` | `SysRoleController` |
| 时间字段 | 一律 `Instant` + `Clock`（**禁止 `LocalDateTime` 出现在实体里**） | `createdAt` |
| 状态值 | 字符串常量枚举，存 `VARCHAR` | `SysStatus.ENABLED` / `UserStatus.ACTIVE` |
| 文案 | 不硬编码中文，传 message key | `ok("response.success.read", data)` |

★ **公共类的类名必须与文件名完全一致**（Java 编译要求，跨平台大小写敏感）。
★ 新增迁移文件名只能是 `V{递增数字}__{描述}.sql`。

---

## 五、硬约束（★ 都是真踩过的坑）

### 1. 已执行过的 Flyway 迁移文件，**一个字都不能改**
位置：`erp-app/src/main/resources/db/migration/`
改一个字（**哪怕只改注释**）→ Flyway checksum 校验失败 → **服务直接起不来**
（`Validate failed: Migrations have failed validation`）。
要补充说明就**新增一个迁移**，不要动老文件。
> 仓库里已有前车之鉴：曾因直接修改已执行迁移（包括注释）导致校验失败、服务起不来。
> 当前迁移共 V1/V2/V3/V4/V5 五份文件，规则同样适用于它们。

### 2. 迁移版本号必须**连续**，不能跳号
★ **内容一个字都不能改** —— 改任何字节（含注释）→ checksum mismatch → **服务起不来**。

★ **文件名（description）可以改，但改完必须对已有部署跑一次 `flyway repair`**：
Flyway 校验时不只看 checksum，**还比对 description**
（且会把文件名里的 `_` 显示成空格：`menu_dev_tools` ↔ `menu dev tools`）。
不改 repair 就直接启动 → `Migration description mismatch for migration version N` → 起不来。
```bash
cd backend && ./mvnw -pl erp-app flyway:repair \
  -Dflyway.url=jdbc:postgresql://localhost:5432/erp -Dflyway.user=erp -Dflyway.password=***
  -Dflyway.locations=filesystem:erp-app/src/main/resources/db/migration
```
★ 改完还要 **`mvn clean`** —— `target/classes` 里留着旧文件副本会让 Flyway 报
`Found more than one migration with version N`。
当前是 **V1…V5**，共 5 个文件（`V1__baseline.sql` + `V2__seed_data.sql` + `V3__merge_home_menu.sql` + `V4__unique_username_email.sql` + `V5__unique_local_credential_user_id.sql`）。
`FlywayMigrationGuardrailTest` 会检查：版本唯一、版本连续、文件名符合 `V<数字>__<描述>.sql`
（**不允许** `R__` 重复迁移、不允许小写 `v`）。
新增迁移 → 用 **V6**，同时要保证前面没有空洞。

### 3. domain 端口接口的 `save` 返回类型**不能写 `void`**
底层是 `JpaRepository`，签名是 `<S extends T> S save(S entity)`。
端口若声明 `void save(...)`，两个父接口的同名方法签名冲突 → 编译期直接报「类型不兼容」。
正确写法：端口声明返回**实体类型**，infra 实现用 `@Override` 继承 `JpaRepository` 的泛型方法。
> 参考实现：`erp-domain/.../system/SysRoleMenuRepository.java`（注释里写清了原因）。

### 4. `@Modifying` 批量删除的返回类型只能是 `void` / `int` / `Integer`
不能写 `long`。Spring Data 只接受这三种。

### 5. 状态字段的流转不要写在 Controller 里
Controller 只做**参数校验 + 响应封装**，不碰业务状态。
状态迁移的判断逻辑放在**领域服务**（domain 的 `XxxService`）里。
> 现状参考：`NamespaceGovernanceService.freeze/unfreeze/archive/restore`、
> `ProfileReviewService.approve/reject`。
> 注：系统管理类（角色/菜单/用户）的状态切换目前在 app 层 AppService 里做（`SysRoleService` 等），
> 新增业务模块请按领域服务的写法来，别再往 AppService 里堆状态机。

### 6. 金额用 `BigDecimal`，在领域层算，**不要在 SQL 里算**
除法、汇率、折扣、税额一律在 Java 侧完成，SQL 只取数。
DB 里金额列用 `NUMERIC(18,2)`、税率用 `NUMERIC(8,4)`。
★ 现状提醒：当前基线已不含业务单据/主数据表，**主代码里还没有一处 `BigDecimal`** ——
你要加的第一个金额字段就是第一处，别用 `double`/`float` 起头。

### 7. `RouteSecurityPolicyRegistry` 的规则**顺序敏感**
位置：`erp-auth/.../policy/RouteSecurityPolicyRegistry.java`。
该表的授权规则用 **`PathPatternRequestMatcher`**（Spring Security 7 已移除 `AntPathRequestMatcher`），
**按声明顺序遍历、首个命中即生效**；API Token 策略内部仍用 `AntPathMatcher`。
所以**具体的规则必须排在通配规则之前**，例如
`/api/v1/admin/menus` 的角色规则要排在 `/api/v1/admin/**` 之前，
`GET /api/v1/auth/menu` 要排在 `/api/v1/admin/**` 之前，否则会被抢先匹配成「只需登录」。

★ **通配一律写 `/**`，不要写 `{/**}`**：
`PathPattern` / `AntPathMatcher` 都会把 `{...}` 当 URI 模板变量，
`/x{/**}` 这类写法对 `/x`、`/x/1` **全都不匹配**（静默失效，不报错）。
已实测验证：`/x/**` 命中 `/x` 和 `/x/1`，`/x{/**}` 两个都不命中。

★ 该注册表里还残留着历史遗留、当前仓库**没有对应 Controller** 的路径规则（包袱）。
删功能时记得同步清理；新增规则前先确认路径确实存在。

### 8. 前端状态管理用 **Pinia**
`import { useUserStore } from "@/stores/user"`，在 `src/stores/` 下。
`frontend/package.json` 里**没有**其它状态管理库依赖，也**不要**新写 `store.getters[...]` / `store.dispatch(...)`。
★ `main.ts` 里必须**先 `app.use(createPinia())` 再 `app.use(router)`**，
否则路由守卫里 `useUserStore()` 会报「no active pinia」。

### 9. 前端动态组件加载用 `import.meta.glob`，**不要写变量式动态 import**
`import(`@/${path}`)` 这种写法 **Vite/Rollup 无法静态分析**，构建告警且运行时可能加载失败。
正确做法见 `src/utils/handleRoutes.ts`：
`import.meta.glob('/src/views/**/*.vue')` 预编译成查表，运行时按路径取。
★ glob 用**项目根绝对路径**（`/src/views/**`），用相对路径 key 会变成 `../views/...`，永远查不到。

### 10. 前端菜单是**后端驱动**的
侧边栏显示的是后端 `sys_menu` 表下发的菜单树（`GET /api/v1/auth/menu`）。
前端路由 = 后端菜单树转换的结果；拉不到 / 为空 / 用户没有菜单授权 → **只加载公共页面**
（首页 `/`、个人中心 `/profile`，由 `routesStore.setPublicRoutes()` 提供），**不会回退到全量后台菜单**
（否则新建的普通用户会看到所有管理页；见 `frontend/src/config/permission.ts`）。
新增页面要在**后端菜单表**里配好（`path` / `component` 相对 `src/views` 的路径 / `permissionCode`），
光写前端页面是不够的。

★ 菜单项的隐藏靠**路由对象顶层的 `hidden` 属性**，**不是 `meta.hidden`** ——
侧边栏的渲染条件是 `v-if="!item.hidden"`。
★ 用 `visible=false` 隐藏会让前端转换时**整条菜单被跳过**，路由根本不注册 → 访问 404。
「不进侧边栏但要能访问」（如个人中心）的正确做法：`visible` 保持 true，
由前端在 `handleRoutes.ts` 的 `HIDDEN_IN_MENU_PATHS` 里标记。

### 11. 前端 4xx **一律不重试**
重发同样的请求结果不会变，只会把 1 次失败放大成 4 次（还会撞上后端登录限流）。
只有 **5xx 和网络中断**才重试。重试逻辑在 `src/utils/request.ts` 的响应拦截器里。

### 12. 前端密码校验必须与后端 `PasswordPolicyValidator` **完全一致**
规则：**≥8 位 + ≥3 种字符类型**（数字/小写/大写/符号）；后端另有**上限 128 位**。
前端 `src/utils/validate.ts` 的 `isPassword()` 已按此实现。
★ 前端**不能比后端松** —— 之前前端只判 6 位，用户提交后才被后端拒，还伴随 3 次无意义重试。

### 13. 分页：后端 **0 基**，前端 `el-pagination` **1 基**
后端 `PageRequest.of(page, size)`，`page` 默认 0；响应 `data = {items, total, page, size}`。
前端换算统一走 `src/api/system.ts` 的 **`toPageParams()`**（`PAGE_OFFSET = 1`）。
后端哪天改成 1-based，只改这一个常量。

### 14. 响应包统一 `{code, msg, data, timestamp, requestId}`
`code = 0` 表示成功（前端 `successCode = [200, 0]`）；
`code = 401` 清登录态跳登录页，`code = 403` 跳 401 页。
Controller 用 `ok(messageKey, data)` 包装，不要自己 new `ApiResponse`。
`requestId` 来自 `RequestIdFilter` 写入的 MDC。

---

## 六、加一个业务模块的标准流程

★ 完整的步骤、文件位置、可复制代码见 **[../docs/extend.md](../docs/extend.md) 第八节**
（那边是操作手册，这里只留不可协商的规则）。

两条最容易漏的：

1. **不要新建 Maven 模块** —— 七模块结构已定，业务代码放进对应的现有模块
2. **菜单要在 `sys_menu` 插一条记录** —— 否则页面**在侧边栏里不出现**
   （菜单是后端驱动的，见硬约束 #10）

---

---

## 七、测试与质量门禁

```bash
# 后端全部单测
cd backend && ./mvnw test

# 只测 app 及其依赖模块（日常最快）
cd backend && ./mvnw -pl erp-app -am test

# 覆盖率（报告在各模块 target/site/jacoco/）
cd backend && ./mvnw verify

# 变异测试（慢，5~15 分钟，别放进每次提交）
cd backend && ./mvnw -pl erp-app -am -Ppitest test
```

- **JaCoCo**：真实门禁只设在 `erp-app`（`jacoco.line.minimum = 0.77`，`check.skip = false`）；
  其他模块只出报告。**阈值只许升不许降**。
  另有**增量覆盖率** `jacoco.diff.line.minimum = 0.80`（只管本次改动的代码行，
  由 `scripts/coverage-diff.sh` 算）—— 绝对值会被存量代码稀释，两道都要满足。
- **PIT**：分两档 —— `-Ppitest-core` 是**硬门禁**（核心 3 个 service，
  存活变异数 > 12 即失败，CI 里跑）；`-Ppitest` 全量只出报告（慢，本地跑）。
- **守卫测试**（改坏了会直接让 `mvn test` 失败）：
  - `FlywayMigrationGuardrailTest` —— 迁移版本唯一 / 连续 / 命名规范；
    并断言 V1 基线保留 `system_account` 列、V2 种子不预插管理员账号且内置账号标记 `system_account`
  - `BackendTimeGuardrailTest` —— 生产代码禁用 `LocalDateTime.now()`；实体禁用 `LocalDateTime` 字段
    （用 `Instant` + 注入的 `Clock`）。扫描范围：`erp-app` / `erp-auth` / `erp-domain`
- 前端：`cd frontend && pnpm test`（Vitest）。`vitest.config.ts` **复用** `vite.config.ts`，
  别在两份配置里各写一份 alias。

---

## 八、常见坑（补刀）

1. **Flyway 校验失败起不来** → 别改老迁移，写新迁移（硬约束 1、2）。
2. **`save` 端口写 void 编译不过** → 返回实体类型（硬约束 3）。
3. **路由规则被通配抢先匹配** → 具体规则往前提（硬约束 7）。
4. **`{/**}` 静默不匹配** → 用 `/**`（硬约束 7）。
5. **菜单配了但侧边栏不显示 / 点进去 404** → 查后端 `sys_menu` 记录、路由 `path`、`component` 路径
   （相对 `src/views`）、`visible`、`status`（硬约束 10）。
6. **想隐藏菜单结果路由也 404** → 别用 `visible=false`，用顶层 `hidden`（硬约束 10）。
7. **4xx 被重试 4 次** → 检查 `request.ts` 的 `noRetry` 判断（硬约束 11）。
8. **前端放行、后端拒绝** → 密码策略要对齐（硬约束 12）。
9. **★ `make` 之前先看 `make help`**：目标名以实际输出为准
   （`build-backend` / `test-backend` / `web-install` / `dev` / `dev-server` …）。
   等价命令：`cd backend && ./mvnw test`、`cd frontend && pnpm test`。
10. **`erp-search` 只是骨架**：`SearchQueryService` / `SearchRebuildService` **没有实现类**，
    也没有任何 Controller 提供搜索端点（注册表里的 `/api/v1/search` 是历史残留）。
    需要搜索能力要自己实现端口 + 建端点。
11. **当前迁移共五个文件**：`V1__baseline.sql`（当前 schema 的完整快照）
    + `V2__seed_data.sql`（菜单 / 权限 / 角色 / 内置账号 / 命名空间）
    + `V3__merge_home_menu.sql`（合并重复的首页菜单）
    + `V4__unique_username_email.sql`（username / email 唯一约束）
    + `V5__unique_local_credential_user_id.sql`（凭证 user_id 唯一约束）。
    后续新增业务表从 **V6** 开始写增量迁移。
    ★ **已有部署不能直接升级到这套迁移** —— 它的 flyway_schema_history 里记着
    另一套版本链的 checksum，与本基线对不上，Flyway 会拒绝启动。
    已有部署请继续用原有的迁移；新部署从基线开始。
    ★ 种子**故意不插入管理员账号** —— 它由 `BootstrapAdminInitializer` 用部署配置里的
    密码创建并自动绑 SUPER_ADMIN；种子里预插会让新部署登不进去（守卫测试盯着这条）。
12. **`listener/` 包目前只有占位** `package-info.java`，需要事件监听时再往里加。
13. **前端不是「纯 TS」**：`src/` 里还剩两个历史遗留的 `.js` 文件 ——
    `src/router/index.js`（静态路由表）和 `src/config/setting.config.js`（通用配置）。
    `tsconfig.json` 开了 `allowJs: true` / `checkJs: false`，所以它们能编译但不报类型错。
    新代码一律写 `.ts`；改这两个文件时注意它们是 ESM 具名导出（不是 CommonJS）。
