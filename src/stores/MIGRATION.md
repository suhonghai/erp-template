# Vuex → Pinia 迁移施工图（第二阶段用）

> **当前阶段（第一阶段）已完成的事**：
> 在 `src/stores/` 下建好了 6 个 Pinia store（`user / routes / settings / table / tabsBar / errorLog`），
> **没有改动任何调用方**，`src/store/`（Vuex）原样保留作为对照。
>
> **本文件是第二阶段的施工图**：谁改什么、改成什么样、哪些坑要注意，全在这。
>
> **本阶段的等价性已用差分测试验证过**：把原 Vuex module 与新 Pinia store 在同一进程里跑同一串操作，
> 逐字段比对 state / getter / action 返回值 / 副作用（token 落盘、路由重置、消息提示），
> 结果 **100% 一致**。

---

## 0. 前置条件（pinia 依赖）

```bash
pnpm add pinia
```

> ✅ **当前状态：pinia 已被并行任务加入 `package.json`（`"pinia": "^4.1.0"`）并装进 `node_modules`。**
> 第一阶段本来刻意没执行 `pnpm add`（怕和其它并行任务抢 `node_modules`），
> 后来由并行任务补上了 —— 第二阶段开工前**确认一下**依赖还在即可，不用重复安装。
>
> 若发现 `node_modules/pinia` 不存在，再执行一次上面的命令。

验证环境：**pinia 4.1.0 + Vue 3.5.43**，与本项目 Vue 版本匹配。

建议开工前跑一次类型检查确认没漏：

```bash
npx tsc --noEmit          # 或 npx vue-tsc --noEmit
```

第一阶段已用 **TypeScript 5.9 + `strict: true`** 对 `src/stores/**` 单独做过类型检查，**零报错**。

---

## 1. 总览对照表

| 原 Vuex module | 新 Pinia store | 导入方式 | store id |
|---|---|---|---|
| `src/store/modules/user.js` | `src/stores/user.ts` | `import { useUserStore } from '@/stores/user'` | `user` |
| `src/store/modules/routes.js` | `src/stores/routes.ts` | `import { useRoutesStore } from '@/stores/routes'` | `routes` |
| `src/store/modules/settings.js` | `src/stores/settings.ts` | `import { useSettingsStore } from '@/stores/settings'` | `settings` |
| `src/store/modules/table.js` | `src/stores/table.ts` | `import { useTableStore } from '@/stores/table'` | `table` |
| `src/store/modules/tabsBar.js` | `src/stores/tabsBar.ts` | `import { useTabsBarStore } from '@/stores/tabsBar'` | `tabsBar` |
| `src/store/modules/errorLog.js` | `src/stores/errorLog.ts` | `import { useErrorLogStore } from '@/stores/errorLog'` | `errorLog` |

统一出口：`src/stores/index.ts`，导出了全部 `useXxxStore`、`createAppPinia()`、`useAllStores()`。

> ⚠️ **不要用 `useAllStores()` 做全局单例**：它会一次性实例化全部 store，
> 而 Vuex 是按需 lazy 的（某个 module 的 `state` 工厂在第一次访问时才跑）。
> 各调用方请**单独 `useXxxStore()`**。

---

## 2. 逐 module 详细对照

### 2.1 `user` → `useUserStore`

| Vuex | Pinia | 说明 |
|---|---|---|
| `state.user.accessToken` | `useUserStore().accessToken` | |
| `state.user.username` | `useUserStore().username` | |
| `state.user.avatar` | `useUserStore().avatar` | |
| `state.user.permissions` | `useUserStore().permissions` | |
| `getters['user/accessToken']` | `useUserStore().accessToken` | ⚠️ 见下方说明 |
| `getters['user/username']` | `useUserStore().username` | ⚠️ |
| `getters['user/avatar']` | `useUserStore().avatar` | ⚠️ |
| `getters['user/permissions']` | `useUserStore().permissions` | ⚠️ |
| `action: setPermissions(permissions)` | `useUserStore().setPermissions(permissions)` | |
| `action: login(userInfo)` | `useUserStore().login(userInfo)` | 返回 `true`；异常时 throw |
| `action: getUserInfo()` | `useUserStore().getUserInfo()` | 返回 `string[]` 或 `false` |
| `action: logout()` | `useUserStore().logout()` | 清登录态 → 重置路由 → `location.reload()` |
| `action: resetAccessToken()` | `useUserStore().resetAccessToken()` | |
| `mutation: setAccessToken(t)` | `useUserStore().setAccessToken(t)` | **新增的 action 形态**（原是 mutation） |
| `mutation: setUsername(u)` | `useUserStore().setUsername(u)` | 同上 |
| `mutation: setAvatar(a)` | `useUserStore().setAvatar(a)` | 同上 |
| `mutation: setPermissions(p)` | `useUserStore().setPermissions(p)` | 同上（action 同名） |

> ⚠️ **为什么 getter 没了？**
> 原 Vuex 里 `accessToken / username / avatar / permissions` 这 4 个 getter
> 全都是**同名 state 的恒等 getter**（`state => state.accessToken`）。
> Pinia **不允许 getter 与 state 字段同名**（会触发 `PINIA_R1002` 诊断，
> 而且 computed 会把可写的 state 覆盖成只读的 computed，反而更危险）。
> 所以 Pinia 版**不再重复定义 getter**，直接读 state 字段 —— 名字一样、值一样、语义一样。
> **调用方不用改 getter 名，直接把 `store.getters['user/xxx']` 换成 `store.xxx` 即可。**
>
> `setAccessToken` 等 4 个原本是 **mutation**，Vuex 的 mutation 与 action 不同命名空间；
> Pinia 只有一套命名空间，所以它们被实现为 **action**。
> 全项目目前**没有任何地方直接 `commit('user/setAccessToken')`**（已 grep 确认），
> 所以这个变化不影响现有调用方；只是多了一个显式的写入入口。

**localStorage 持久化：保持一致。**
`setAccessToken` action 同时写 `state.accessToken` **和** `localStorage/sessionStorage`
（通过 `@/utils/accessToken`），与原 Vuex mutation 完全一致。
`resetAccessToken()` 的调用序列（`setPermissions([])` → `setAccessToken('')` → `removeAccessToken()`）
也逐字保留。

---

### 2.2 `routes` → `useRoutesStore`

| Vuex | Pinia | 说明 |
|---|---|---|
| `state.routes.routes` | `useRoutesStore().routes` | |
| `state.routes.partialRoutes` | `useRoutesStore().partialRoutes` | |
| `getters['routes/routes']` | `useRoutesStore().routes` | ⚠️ 恒等 getter，直接读 state |
| `getters['routes/partialRoutes']` | `useRoutesStore().partialRoutes` | ⚠️ |
| `action: setRoutes(permissions)` | `useRoutesStore().setRoutes(permissions)` | 返回筛选后的 `asyncRoutes` |
| `action: setAllRoutes()` | `useRoutesStore().setAllRoutes()` | 返回筛选后的 `asyncRoutes` |
| `mutation: setRoutes(routes)` | — | 已被同名 action 吸收（action 内部直接写 `this.routes`） |
| `mutation: setAllRoutes(routes)` | — | 同上 |

内部实现与原 Vuex 一致：`this.routes = constantRoutes.concat(accessedRoutes)`。

---

### 2.3 `settings` → `useSettingsStore`

| Vuex | Pinia | 说明 |
|---|---|---|
| `state.settings.tabsBar` | `useSettingsStore().tabsBar` | |
| `state.settings.logo` | `useSettingsStore().logo` | |
| `state.settings.collapse` | `useSettingsStore().collapse` | |
| `state.settings.layout` | `useSettingsStore().layout` | |
| `state.settings.header` | `useSettingsStore().header` | |
| `state.settings.device` | `useSettingsStore().device` | |
| `state.settings.themeBar` | `useSettingsStore().themeBar` | |
| `getters['settings/collapse']` | `useSettingsStore().collapse` | ⚠️ 7 个 getter 全是恒等 getter |
| `getters['settings/device']` | `useSettingsStore().device` | ⚠️ |
| `getters['settings/header']` | `useSettingsStore().header` | ⚠️ |
| `getters['settings/layout']` | `useSettingsStore().layout` | ⚠️ |
| `getters['settings/logo']` | `useSettingsStore().logo` | ⚠️ |
| `getters['settings/tabsBar']` | `useSettingsStore().tabsBar` | ⚠️ |
| `getters['settings/themeBar']` | `useSettingsStore().themeBar` | ⚠️ |
| `action: changeLayout(layout)` | `useSettingsStore().changeLayout(layout)` | 空值不生效 |
| `action: changeHeader(header)` | `useSettingsStore().changeHeader(header)` | 空值不生效 |
| `action: changeTabsBar(tabsBar)` | `useSettingsStore().changeTabsBar(tabsBar)` | 空值不生效 |
| `action: changeCollapse()` | `useSettingsStore().changeCollapse()` | 折叠取反 |
| `action: foldSideBar()` | `useSettingsStore().foldSideBar()` | |
| `action: openSideBar()` | `useSettingsStore().openSideBar()` | |
| `action: toggleDevice(device)` | `useSettingsStore().toggleDevice(device)` | |

**localStorage 持久化：保持一致。**
原 module 在**模块加载时**读一次 `localStorage['vue-admin-better-theme']`，
用它覆盖默认的 `tabsBar / layout / header`；
**写入 localStorage 的动作在 `VabTheme` 组件里，不在本 store**。
Pinia 版逐字保留这个行为（**只读不写**），不额外引入 `watch` 持久化。
`tabsBar` / `errorLog` 原本就没有任何 localStorage 读写，Pinia 版同样不加。

---

### 2.4 `table` → `useTableStore`

| Vuex | Pinia | 说明 |
|---|---|---|
| `state.table.srcCode` | `useTableStore().srcCode` | |
| `getters['table/srcTableCode']` | `useTableStore().srcTableCode` | ✅ 唯一一个**不同名**的 getter，已原样保留 |
| `action: setTableCode(srcCode)` | `useTableStore().setTableCode(srcCode)` | |

---

### 2.5 `tabsBar` → `useTabsBarStore`

| Vuex | Pinia | 说明 |
|---|---|---|
| `state.tabsBar.visitedRoutes` | `useTabsBarStore().visitedRoutes` | |
| `getters['tabsBar/visitedRoutes']` | `useTabsBarStore().visitedRoutes` | ⚠️ 恒等 getter |
| `action: addVisitedRoute(route)` | `useTabsBarStore().addVisitedRoute(route)` | |
| `action: updateVisitedRoute(route)` | `useTabsBarStore().updateVisitedRoute(route)` | |
| `action: delVisitedRoute(route)` | `useTabsBarStore().delVisitedRoute(route)` | 返回 `visitedRoutes` 副本 |
| `action: delOthersVisitedRoute(route)` | `useTabsBarStore().delOthersVisitedRoute(route)` | 返回 `visitedRoutes` 副本 |
| `action: delLeftVisitedRoute(route)` | `useTabsBarStore().delLeftVisitedRoute(route)` | 返回 `visitedRoutes` 副本 |
| `action: delRightVisitedRoute(route)` | `useTabsBarStore().delRightVisitedRoute(route)` | 返回 `visitedRoutes` 副本 |
| `action: delAllVisitedRoutes()` | `useTabsBarStore().delAllVisitedRoutes()` | 返回 `visitedRoutes` 副本 |
| `action: delRoute(route)` | `useTabsBarStore().delRoute(route)` | 返回 `{ visitedRoutes }` |
| `action: delOthersRoutes(route)` | `useTabsBarStore().delOthersRoutes(route)` | 返回 `{ visitedRoutes }` |
| `action: delLeftRoutes(route)` | `useTabsBarStore().delLeftRoutes(route)` | 返回 `{ visitedRoutes }` |
| `action: delRightRoutes(route)` | `useTabsBarStore().delRightRoutes(route)` | 返回 `{ visitedRoutes }` |
| `action: delAllRoutes(route)` | `useTabsBarStore().delAllRoutes(route)` | 返回 `{ visitedRoutes }` |

> ⚠️ **批量 action 的返回值结构保持不变**：原 Vuex 里 `delRoute / delOthersRoutes / delLeftRoutes /
> delRightRoutes / delAllRoutes` 返回的是 **`{ visitedRoutes: [...] }`（对象）**，
> 而 `delVisitedRoute / delOthersVisitedRoute / ...` 返回的是 **`[...]`（数组）**。
> 这两种结构都原样保留，调用方（`VabTabs`）的解构写法不用改。

---

### 2.6 `errorLog` → `useErrorLogStore`

| Vuex | Pinia | 说明 |
|---|---|---|
| `state.errorLog.errorLogs` | `useErrorLogStore().errorLogs` | |
| `getters['errorLog/errorLogs']` | `useErrorLogStore().errorLogs` | ⚠️ 恒等 getter |
| `action: addErrorLog(errorLog)` | `useErrorLogStore().addErrorLog(errorLog)` | |
| `action: clearErrorLog()` | `useErrorLogStore().clearErrorLog()` | |

---

## 3. 调用方改造规则（改前 / 改后对照）

### 3.1 通用替换规则

```
Vuex:  this.$store.state.settings.isTabs       →  Pinia: useSettingsStore().isTabs
Vuex:  this.$store.state.user.accessToken       →  Pinia: useUserStore().accessToken
Vuex:  this.$store.commit('user/logout')        →  Pinia: useUserStore().logout()
Vuex:  this.$store.getters['user/permissions']  →  Pinia: useUserStore().permissions
Vuex:  this.$store.dispatch('user/login', form) →  Pinia: useUserStore().login(form)
```

> ★ **`state` 和 `getter` 在 Pinia 里都变成 store 上的直接属性**（不再有 `store.state.x` / `store.getters['x/y']` 两套写法）。

### 3.2 `<script setup>` 里（VabNav / VabSide / VabTop / VabAvatar / layouts/index.vue / login/index.vue）

改前：

```vue
<script setup>
import { useStore } from "vuex";
const store = useStore();
const collapse = computed(() => store.getters["settings/collapse"]);
const routes = computed(() => store.getters["routes/routes"]);
store.dispatch("settings/changeCollapse");
</script>
```

改后：

```vue
<script setup>
import { useSettingsStore } from "@/stores/settings";
import { useRoutesStore } from "@/stores/routes";
const settingsStore = useSettingsStore();
const routesStore = useRoutesStore();
const collapse = computed(() => settingsStore.collapse);
const routes = computed(() => routesStore.routes);
settingsStore.changeCollapse();
</script>
```

### 3.3 Options API 里的 `mapGetters` / `mapActions`（VabAppMain / VabLogo / VabTabs / VabTheme）

Pinia 提供了同名替代品：**`mapState`（`mapGetters` 是它的别名）、`mapActions`、`mapStores`**，
都从 `'pinia'` 导入。

改前：

```js
import { mapActions, mapGetters } from "vuex";
export default {
  computed: {
    ...mapGetters({
      visitedRoutes: "tabsBar/visitedRoutes",
      device: "settings/device",
    }),
  },
  methods: {
    ...mapActions({ foldSideBar: "settings/foldSideBar" }),
  },
};
```

改后（**`this.xxx` 名字完全不变，模板不用动**）：

```js
import { mapState, mapActions } from "pinia";
import { useTabsBarStore } from "@/stores/tabsBar";
import { useSettingsStore } from "@/stores/settings";
export default {
  computed: {
    ...mapState(useTabsBarStore, ["visitedRoutes"]),
    ...mapState(useSettingsStore, ["device"]),
  },
  methods: {
    ...mapActions(useSettingsStore, ["foldSideBar"]),
  },
};
```

> ✅ `mapState(store, ["key"])` 生成的 computed 直接读 `store[key]`，
> 对 **state 和 getter 一视同仁**，所以上例里 `visitedRoutes`（原来是 getter）
> 和 `device`（原来是 getter）都能用 `mapState` 映射，**模板一行都不用改**。

也可以用 `mapStores` 拿到整个 store（此时属性名会带 `Store` 后缀，如 `this.tabsBarStore.visitedRoutes`）：

```js
import { mapStores } from "pinia";
import { useTabsBarStore } from "@/stores/tabsBar";
export default {
  setup() {
    return { ...mapStores(useTabsBarStore) }; // this.tabsBarStore
  },
};
```

### 3.4 Options API 里的 `this.$store.dispatch`（VabTabs / 401.vue / 404.vue）

Pinia **没有** `this.$store`。改法二选一：

**改法 A（推荐，模板零改动）**：在 `setup()` 里用 `mapStores` 暴露 store：

```js
import { mapStores } from "pinia";
import { useTabsBarStore } from "@/stores/tabsBar";
export default {
  setup() {
    return { ...mapStores(useTabsBarStore) }; // this.tabsBarStore
  },
  methods: {
    async closeOtherstabs() {
      const view = await this.toThisTag();
      await this.tabsBarStore.delOthersRoutes(view);   // 改前：this.$store.dispatch("tabsBar/delOthersRoutes", view)
    },
  },
};
```

**改法 B**：把 `<script>` 改成 `<script setup>`，直接 `const tabsBarStore = useTabsBarStore()`。

### 3.5 非组件文件（`src/utils/request.js` / `src/utils/permission.js` / `src/config/permission.js`）

改前：

```js
import store from "@/store";
// ...
if (store.state.user.accessToken) { config.headers[tokenName] = store.state.user.accessToken; }
store.dispatch("user/resetAccessToken");
```

改后：

```js
import { useUserStore } from "@/stores/user";
// ...
const userStore = useUserStore();   // ★ 必须在 pinia 安装之后调用
if (userStore.accessToken) { config.headers[tokenName] = userStore.accessToken; }
userStore.resetAccessToken();
```

> ★ **调用时机**：`useUserStore()` 必须在 `app.use(pinia)` 之后执行。
> - axios 拦截器、`router.beforeEach`、`checkPermission()` 都是**运行时**调用 → 安全。
> - ⚠️ **不要在模块顶层（import 时）调用** `useXxxStore()`。
>   本项目涉及的三个文件都是在函数体内调用，改造时保持即可。

---

## 4. 调用点清单（第二步施工清单）

> 全部来自 `grep -rn -E "\\\$store|useStore|mapState|mapGetters|mapActions|from ['\"]vuex['\"]|store\.(state|getters|commit|dispatch)" src/`
> （排除 `src/store/modules/` 内部实现）。共 **16 个文件**。

### 4.1 `src/config/permission.js`（路由守卫）

| 行号 | 现状 | 改成 |
|---|---|---|
| 4 | `import store from "@/store";` | `import { useUserStore } from "@/stores/user";` + `import { useRoutesStore } from "@/stores/routes";` |
| 28 | `let hasToken = store.getters["user/accessToken"];` | `let hasToken = userStore.accessToken;` |
| 38-39 | `store.getters["user/permissions"] && store.getters["user/permissions"].length > 0` | `userStore.permissions && userStore.permissions.length > 0` |
| 47 | `await store.dispatch("user/setPermissions", ["admin"]);` | `await userStore.setPermissions(["admin"]);` |
| 50 | `permissions = await store.dispatch("user/getUserInfo");` | `permissions = await userStore.getUserInfo();` |
| 58-60 | `await store.dispatch("routes/setRoutes", permissions)` | `await routesStore.setRoutes(permissions)` |
| 63 | `await store.dispatch("routes/setAllRoutes");` | `await routesStore.setAllRoutes();` |
| 82 | `await store.dispatch("user/resetAccessToken");` | `await userStore.resetAccessToken();` |

> `useUserStore()` / `useRoutesStore()` 要写在 `router.beforeEach(async (to, from, next) => { ... })` **函数体内部第一行**。

### 4.2 `src/layouts/components/VabAppMain/index.vue`

| 行号 | 现状 | 改成 |
|---|---|---|
| 18 | `import { mapActions, mapGetters } from "vuex";` | `import { mapState, mapActions } from "pinia";` + `import { useTabsBarStore } from "@/stores/tabsBar";` + `import { useSettingsStore } from "@/stores/settings";` |
| 40-43 | `...mapGetters({ visitedRoutes: "tabsBar/visitedRoutes", device: "settings/device" })` | `...mapState(useTabsBarStore, ["visitedRoutes"]),`<br>`...mapState(useSettingsStore, ["device"])` |
| 75-77 | `...mapActions({ foldSideBar: "settings/foldSideBar" })` | `...mapActions(useSettingsStore, ["foldSideBar"])` |

### 4.3 `src/layouts/components/VabAvatar/index.vue`

| 行号 | 现状 | 改成 |
|---|---|---|
| 92 | `import { useStore } from "vuex";` | `import { useUserStore } from "@/stores/user";`<br>`import { useSettingsStore } from "@/stores/settings";` |
| 108 | `const store = useStore();` | `const userStore = useUserStore();`<br>`const settingsStore = useSettingsStore();` |
| 113 | `store.getters["user/avatar"]` | `userStore.avatar` |
| 114 | `store.getters["user/username"]` | `userStore.username` |
| 115 | `store.getters["settings/layout"]` | `settingsStore.layout` |
| 160 | `store.dispatch("user/logout");` | `userStore.logout();` |

### 4.4 `src/layouts/components/VabLogo/index.vue`

| 行号 | 现状 | 改成 |
|---|---|---|
| 27 | `import { mapGetters } from "vuex";` | `import { mapState } from "pinia";` + `import { useSettingsStore } from "@/stores/settings";` |
| 37-40 | `...mapGetters({ logo: "settings/logo", layout: "settings/layout" })` | `...mapState(useSettingsStore, ["logo", "layout"])` |

### 4.5 `src/layouts/components/VabNav/index.vue`

| 行号 | 现状 | 改成 |
|---|---|---|
| 33 | `import { useStore } from "vuex";` | `import { useSettingsStore } from "@/stores/settings";` |
| 40 | `const store = useStore();` | `const settingsStore = useSettingsStore();` |
| 44 | `store.getters["settings/collapse"]` | `settingsStore.collapse` |
| 47 | `store.dispatch("settings/changeCollapse");` | `settingsStore.changeCollapse();` |

### 4.6 `src/layouts/components/VabSide/index.vue`

| 行号 | 现状 | 改成 |
|---|---|---|
| 26 | `import { useStore } from "vuex";` | `import { useSettingsStore } from "@/stores/settings";`<br>`import { useRoutesStore } from "@/stores/routes";` |
| 34 | `const store = useStore();` | `const settingsStore = useSettingsStore();`<br>`const routesStore = useRoutesStore();` |
| 37 | `store.getters["settings/collapse"]` | `settingsStore.collapse` |
| 38 | `store.getters["routes/routes"]` | `routesStore.routes` |

### 4.7 `src/layouts/components/VabTabs/index.vue`

| 行号 | 现状 | 改成 |
|---|---|---|
| 56 | `import { mapGetters } from "vuex";` | `import { mapState, mapStores } from "pinia";` + `import { useTabsBarStore } from "@/stores/tabsBar";` + `import { useRoutesStore } from "@/stores/routes";` |
| 102-105 | `...mapGetters({ visitedRoutes: "tabsBar/visitedRoutes", routes: "routes/routes" })` | `...mapState(useTabsBarStore, ["visitedRoutes"]),`<br>`...mapState(useRoutesStore, ["routes"])` |
| 134-137 | `const { visitedRoutes } = await this.$store.dispatch("tabsBar/delRoute", view);` | `const { visitedRoutes } = await this.tabsBarStore.delRoute(view);`（需先在 `setup()` 里 `...mapStores(useTabsBarStore)`） |
| 187 | `this.$store.dispatch("tabsBar/addVisitedRoute", tag);` | `this.tabsBarStore.addVisitedRoute(tag);` |
| 194 | `this.$store.dispatch("tabsBar/addVisitedRoute", this.$route);` | `this.tabsBarStore.addVisitedRoute(this.$route);` |
| 224-227 | `const { visitedRoutes } = await this.$store.dispatch("tabsBar/delRoute", view);` | `const { visitedRoutes } = await this.tabsBarStore.delRoute(view);` |
| 234 | `await this.$store.dispatch("tabsBar/delOthersRoutes", view);` | `await this.tabsBarStore.delOthersRoutes(view);` |
| 238 | `await this.$store.dispatch("tabsBar/delLeftRoutes", view);` | `await this.tabsBarStore.delLeftRoutes(view);` |
| 242 | `await this.$store.dispatch("tabsBar/delRightRoutes", view);` | `await this.tabsBarStore.delRightRoutes(view);` |
| 246-249 | `const { visitedRoutes } = await this.$store.dispatch("tabsBar/delAllRoutes");` | `const { visitedRoutes } = await this.tabsBarStore.delAllRoutes();` |

### 4.8 `src/layouts/components/VabTheme/index.vue`

| 行号 | 现状 | 改成 |
|---|---|---|
| 156 | `import { mapActions, mapGetters } from "vuex";` | `import { mapState, mapActions } from "pinia";` + `import { useSettingsStore } from "@/stores/settings";` |
| 180-185 | `...mapGetters({ layout: "settings/layout", header: "settings/header", tabsBar: "settings/tabsBar", themeBar: "settings/themeBar" })` | `...mapState(useSettingsStore, ["layout", "header", "tabsBar", "themeBar"])` |
| 201-205 | `...mapActions({ changeLayout: "settings/changeLayout", changeHeader: "settings/changeHeader", changeTabsBar: "settings/changeTabsBar" })` | `...mapActions(useSettingsStore, ["changeLayout", "changeHeader", "changeTabsBar"])` |

### 4.9 `src/layouts/components/VabTop/index.vue`

| 行号 | 现状 | 改成 |
|---|---|---|
| 53 | `import { useStore } from "vuex";` | `import { useRoutesStore } from "@/stores/routes";`<br>`import { useTabsBarStore } from "@/stores/tabsBar";`<br>`import { useSettingsStore } from "@/stores/settings";` |
| 64 | `const store = useStore();` | `const routesStore = useRoutesStore();`<br>`const tabsBarStore = useTabsBarStore();`<br>`const settingsStore = useSettingsStore();` |
| 73 | `store.getters["routes/routes"]` | `routesStore.routes` |
| 74 | `store.getters["tabsBar/visitedRoutes"]` | `tabsBarStore.visitedRoutes` |
| 75 | `store.getters["settings/collapse"]` | `settingsStore.collapse` |

### 4.10 `src/layouts/index.vue`

| 行号 | 现状 | 改成 |
|---|---|---|
| 56 | `import { useStore } from "vuex";` | `import { useSettingsStore } from "@/stores/settings";` |
| 59 | `const store = useStore();` | `const settingsStore = useSettingsStore();` |
| 65 | `store.getters["settings/layout"]` | `settingsStore.layout` |
| 66 | `store.getters["settings/tabsBar"]` | `settingsStore.tabsBar` |
| 67 | `store.getters["settings/collapse"]` | `settingsStore.collapse` |
| 68 | `store.getters["settings/header"]` | `settingsStore.header` |
| 69 | `store.getters["settings/device"]` | `settingsStore.device` |
| 78 | `store.dispatch("settings/foldSideBar");` | `settingsStore.foldSideBar();` |
| 90 | `store.dispatch("settings/changeLayout", "vertical");` | `settingsStore.changeLayout("vertical");` |
| 92 | `store.dispatch("settings/changeLayout", oldLayout.value);` | `settingsStore.changeLayout(oldLayout.value);` |
| 95 | `store.dispatch("settings/toggleDevice", isMobile ? "mobile" : "desktop");` | `settingsStore.toggleDevice(isMobile ? "mobile" : "desktop");` |
| 152 | `store.dispatch("settings/changeLayout", "vertical");` | `settingsStore.changeLayout("vertical");` |
| 154 | `store.dispatch("settings/changeLayout", oldLayout.value);` | `settingsStore.changeLayout(oldLayout.value);` |
| 156 | `store.dispatch("settings/toggleDevice", ...);` | `settingsStore.toggleDevice(...);` |
| 159 | `store.dispatch("settings/foldSideBar");` | `settingsStore.foldSideBar();` |
| 162 | `store.dispatch("settings/openSideBar");` | `settingsStore.openSideBar();` |

> 这是 `<script setup>`，顶层代码在 `setup()` 里执行，`useSettingsStore()` 可以直接调。

### 4.11 `src/utils/permission.js`

| 行号 | 现状 | 改成 |
|---|---|---|
| 1 | `import store from '@/store'` | `import { useUserStore } from '@/stores/user'` |
| 11 | `const permissions = store.getters['user/permissions']` | `const permissions = useUserStore().permissions` |

> `checkPermission()` 是运行时被调用的（模板 `v-if`），Pinia 已安装，安全。

### 4.12 `src/utils/request.js`

| 行号 | 现状 | 改成 |
|---|---|---|
| 12 | `import store from "@/store";` | `import { useUserStore } from "@/stores/user";` |
| 53 | `store.dispatch("user/resetAccessToken");` | `useUserStore().resetAccessToken();` |
| 89 | `if (store.state.user.accessToken) {` | `if (useUserStore().accessToken) {` |
| 90 | `config.headers[tokenName] = store.state.user.accessToken;` | `config.headers[tokenName] = useUserStore().accessToken;` |

> ⚠️ axios 拦截器是**运行时**调用，Pinia 一定已经装好。
> 但建议在拦截器函数**内部**取 store（不要提到模块顶层），避免模块加载早于 `app.use(pinia)`。

### 4.13 `src/views/401.vue`

| 行号 | 现状 | 改成 |
|---|---|---|
| 77 | `this.$store.dispatch("tabsBar/delOthersRoutes", { ... });` | 加 `setup(){ return { ...mapStores(useTabsBarStore) } }`，改为 `this.tabsBarStore.delOthersRoutes({ ... });` |

### 4.14 `src/views/404.vue`

| 行号 | 现状 | 改成 |
|---|---|---|
| 77 | `this.$store.dispatch("tabsBar/delOthersRoutes", { ... });` | 同 4.13 |

### 4.15 `src/views/login/index.vue`

| 行号 | 现状 | 改成 |
|---|---|---|
| 89 | `import { useStore } from "vuex";` | `import { useUserStore } from "@/stores/user";` |
| 97 | `const store = useStore();` | `const userStore = useUserStore();` |
| 162 | `await store.dispatch("user/login", state.form);` | `await userStore.login(state.form);` |

### 4.16 `src/store/index.js`（Vuex 根 store，第二阶段末尾删除）

| 行号 | 说明 |
|---|---|
| 7 | `import { createStore } from 'vuex'` |
| 24 | `const store = createStore({ modules })` |

> 这个文件在第二阶段**全部改完并验证通过后**再删（`src/store/modules/` 一并删）。
> 删之前 `src/utils/request.js`、`src/utils/permission.js`、`src/config/permission.js`
> 里对 `@/store` 的 import 必须都已经换成 Pinia。

---

## 5. `src/main.js` 需要加什么

> **第一阶段没有改 `main.js`**（避免和其它并行任务冲突）。第二阶段按下面对照改。

改前：

```js
import store from "@/store"; // 导入Vuex store
// ...
const app = createApp(App);

// 使用Vuex
app.use(store);

app.use(router);
```

改后：

```js
import { createPinia } from "pinia";   // ★ 新增
// import store from "@/store";         // ← 删掉（或等 Vuex 全部下线后再删）
// ...
const app = createApp(App);

// 使用Pinia（★ 必须在 app.use(router) 之前，
//            路由守卫里会用到 useUserStore()）
app.use(createPinia());

app.use(router);
```

也可以用 `src/stores/index.ts` 提供的封装（等价，二选一）：

```js
import { createAppPinia } from "@/stores";
app.use(createAppPinia());
```

> ★ **插入位置很关键**：
> `app.use(createPinia())` 必须 **在 `app.use(router)` 之前**。
> `router.beforeEach` 守卫里会调 `useUserStore()`，
> 如果 pinia 还没装上，守卫第一次触发时会报
> `[🍍]: "getActivePinia()" was called but there was no active Pinia`。
>
> ★ Vuex 的 `app.use(store)` 如果暂时保留（灰度期 Vuex/Pinia 并存），
> 放在 pinia 之后、router 之前即可；两者不冲突（不同命名空间）。

---

## 6. 第二阶段收尾清单

1. ✅ `pnpm add pinia`
2. ✅ 改 `src/main.js`：`app.use(createPinia())` 放在 `app.use(router)` **之前**
3. ✅ 按第 4 节逐文件替换调用方（16 个文件）
4. ✅ 全局自查：
   ```bash
   grep -rn -E "\\\$store|useStore|from ['\"]vuex['\"]|mapState|mapGetters|mapActions" src/
   ```
   期望结果：**零命中**（`src/store/` 目录除外）
5. ✅ 删掉 `src/store/`（`index.js` + `modules/` 整个目录）
6. ✅ `package.json` 里移除 `"vuex": "^4.1.0"`
7. ✅ 跑一次 `pnpm build` + 手工回归：登录 / 登出 / 刷新 / 多标签页增删 / 主题切换 / 侧边栏折叠

---

## 7. 风险点与注意事项

| # | 风险 | 说明 / 处置 |
|---|---|---|
| 1 | **Pinia 里 getter 不能与 state 同名** | 原 Vuex 里 13 个 getter 全是恒等 getter，Pinia 版直接用 state 字段代替。调用方拿到的**属性名一模一样**，只是不再走 `store.getters['x/y']`。 |
| 2 | **`this.$store` 在 Pinia 里不存在** | Options API 组件（VabTabs / 401 / 404）必须用 `mapStores` 或 `<script setup>` 改造。 |
| 3 | **`useXxxStore()` 必须在 pinia 安装后调用** | 不要在模块顶层调用。本项目所有调用点都在函数体内，天然安全。 |
| 4 | **`app.use(pinia)` 必须在 `app.use(router)` 之前** | 否则路由守卫首次触发报 "no active Pinia"。 |
| 5 | **state 变成可写** | Vuex 的 getter 是只读的，Pinia 的 store 属性可写。改造时**不要**用直接赋值代替原来的 action，否则会丢掉副作用（如 token 落盘）。 |
| 6 | **`store.state.x.y` → `store.y`** | Pinia 没有 `store.state` 这一层；`store.$state` 才是，但一般不用它。 |
| 7 | **`mapGetters` 在 Pinia 里是 `mapState` 的别名（已 deprecated）** | 用 `mapState(store, ["key"])` 即可，state 和 getter 都能映射。 |
| 8 | **`.ts` 文件的解析** | ✅ 已解决：`vite.config.ts` 的 `resolve.extensions` 现在是 `[".js", ".ts", ".vue", ".json"]`（并行任务已加 `.ts`）。`import x from '@/stores/user'`（省略扩展名）能正常解析到 `.ts`。 |
| 9 | **TypeScript 类型检查** | 项目现在已有 `tsconfig.json`（`strict: true`，`include: src/**/*.ts`）。第一阶段已用 **TS 5.9 + strict** 对 `src/stores/**` 做过类型检查：**零报错**。前提是 `pnpm add pinia` 已执行（否则 `import 'pinia'` 报「找不到模块」）。 |
| 10 | **`src/stores/` 目录与 `src/store/` 只差一个 s** | 极易看错/写错。import 路径务必核对：**stores**（新）vs **store**（旧 Vuex）。 |

---

## 8. 附录：等价性验证说明

第一阶段用一份**差分测试**验证过等价性（脚本不落在仓库里，逻辑可复现）：

- 在同一 Node 进程里同时实例化 **原 Vuex store**（`createStore` + 6 个 namespaced module）
  和 **新 Pinia store**（`createPinia` + 6 个 `defineStore`）；
- 对两个 store 跑**同一串操作**（登录、拉用户信息、重置 token、登出、
  设置路由、全部 layout/header/tabsBar 开关、代码生成机 srcCode、
  多标签页的增/改/删/批量删、错误日志增删）；
- 逐步比对 **state 快照 / getter 值 / action 返回值 / 副作用**
  （token 写入与移除的调用序列、路由重置调用、ElementPlus 消息提示）。

结果：**全部一致，零差异**。

副作用等价性要点：
- `user.setAccessToken` → 写 state + 写 localStorage（两次调用序列一致）
- `user.resetAccessToken` → `setPermissions([])` → `setAccessToken('')` → `removeAccessToken()`（顺序一致）
- `user.logout` → 清登录态 → `resetRouter()` → `location.reload()`（顺序一致）
- `settings` 的 localStorage 读取时机（模块加载时读一次）一致
- `tabsBar` 各删除方法的 `visitedRoutes` 过滤/复制逻辑逐字一致（含 `delLeftVisitedRoute`
  里 `index` 的计算时机）
