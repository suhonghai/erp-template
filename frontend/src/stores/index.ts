/**
 * @description Pinia store 汇总出口
 *
 * ★ 第一阶段产物：只建 store，不动任何调用方。
 *   第二步（切换调用方）的施工图见 `src/stores/MIGRATION.md`。
 *
 * ★ 依赖前提：**pinia 尚未加入 package.json**，需要先执行：
 *     pnpm add pinia
 *   （本阶段刻意不执行，避免和其他并行任务抢 node_modules）
 */

import { createPinia } from 'pinia'

import { useUserStore } from './user'
import { useRoutesStore } from './routes'
import { useSettingsStore } from './settings'
import { useTableStore } from './table'
import { useTabsBarStore } from './tabsBar'
import { useErrorLogStore } from './errorLog'

export { useUserStore, derivePermissions, SESSION_TOKEN, ROLE_PERMISSION_MAP } from './user'
export { useRoutesStore } from './routes'
export { useSettingsStore } from './settings'
export { useTableStore } from './table'
export { useTabsBarStore } from './tabsBar'
export { useErrorLogStore } from './errorLog'

export type { UserState, UserInfo } from './user'
export type { RoutesState, RouteItem } from './routes'
export type { SettingsState } from './settings'
export type { TableState } from './table'
export type { TabsBarState, VisitedRoute } from './tabsBar'
export type { ErrorLogState } from './errorLog'

/**
 * 创建 Pinia 实例。
 * ★ 第二步在 `src/main.js` 里加：
 *     import { createAppPinia } from '@/stores'
 *     app.use(createAppPinia())
 *   （也可以直接 `app.use(createPinia())`，效果等价）
 */
export function createAppPinia() {
  return createPinia()
}

/**
 * 聚合出口：一次拿到全部 store 实例。
 *
 * ★ 原 Vuex 的 `src/store/index.js` 没有类似聚合（它只导出默认 store 实例），
 *   这里提供 `useAllStores()` 作为便利封装，**不是**迁移必需项，
 *   第二步各调用方仍应按需单独 `useXxxStore()`，避免一次实例化所有 store。
 *
 * ⚠️ 注意：`useAllStores()` 必须在 Pinia 已安装之后调用（组件 setup 内 / app.use 之后）。
 */
export function useAllStores() {
  return {
    user: useUserStore(),
    routes: useRoutesStore(),
    settings: useSettingsStore(),
    table: useTableStore(),
    tabsBar: useTabsBarStore(),
    errorLog: useErrorLogStore(),
  }
}
