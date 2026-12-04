/**
 * @description Pinia 版「路由拦截状态管理」（all 模式与 intelligence 模式）
 *
 * ★ 对应原 Vuex module：`src/store/modules/routes.js`
 * ★ 第一阶段产物：只建 store，不动调用方（切换方案见 `src/stores/MIGRATION.md`）。
 */

import { defineStore } from 'pinia'
import { asyncRoutes, constantRoutes } from '@/router'
import { filterAsyncRoutes } from '@/utils/handleRoutes'

/**
 * 路由条目类型。
 * `@/router` 是 .js 文件，没有类型信息，这里放宽成 any[]，
 * 避免硬编导致第二步切换时类型报错。
 */
export type RouteItem = any

export interface RoutesState {
  /** constantRoutes + 筛选后的 asyncRoutes */
  routes: RouteItem[]
  /** 预留给按需加载的局部路由 */
  partialRoutes: RouteItem[]
}

export const useRoutesStore = defineStore('routes', {
  state: (): RoutesState => ({
    routes: [],
    partialRoutes: [],
  }),

  /**
   * ★ 与原 Vuex 的 getter 一一对应说明：
   *   原 Vuex 的 getters 是 `routes / partialRoutes`，
   *   两者**都是同名 state 的恒等 getter**（`state => state.xxx`）。
   *   Pinia 不允许 getter 与 state 字段同名（PINIA_R1002），
   *   因此不再重复定义，直接读 state 字段，值与语义完全等价：
   *
   *   Vuex:  store.getters['routes/routes']        →  Pinia: useRoutesStore().routes
   *   Vuex:  store.getters['routes/partialRoutes'] →  Pinia: useRoutesStore().partialRoutes
   */
  getters: {},

  actions: {
    /**
     * intelligence 模式设置路由：按 permissions 过滤 asyncRoutes。
     * @returns 筛选后的 asyncRoutes（原 Vuex 行为一致）
     */
    async setRoutes(permissions: string[]): Promise<RouteItem[]> {
      // 根据 permissions 做路由筛选
      const accessedRoutes = filterAsyncRoutes(asyncRoutes, permissions)
      this.routes = constantRoutes.concat(accessedRoutes)
      return accessedRoutes
    },

    /**
     * all 模式设置路由。
     *
     * ★ ERP 模板改造点（与原 Vuex 一致）：后端**没有**菜单下发接口
     *   （上游的 /menu/navigate 在本项目不存在），
     *   所以静态路由模式直接使用前端本地定义的 asyncRoutes，不再向后端要菜单。
     * @returns 筛选后的 asyncRoutes
     */
    async setAllRoutes(): Promise<RouteItem[]> {
      const accessedRoutes = filterAsyncRoutes(asyncRoutes, ['admin'])
      this.routes = constantRoutes.concat(accessedRoutes)
      return accessedRoutes
    },
  },
})

export default useRoutesStore
