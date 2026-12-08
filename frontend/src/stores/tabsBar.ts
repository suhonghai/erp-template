/**
 * @description Pinia 版「tabsBar 多标签页逻辑」
 *
 * ★ 对应原 Vuex module：`src/store/modules/tabsBar.js`
 * ★ 第一阶段产物：只建 store，不动调用方（切换方案见 `src/stores/MIGRATION.md`）。
 *
 * ★ 关于 localStorage 持久化：原 Vuex module **没有**任何 localStorage 读写，
 *   多标签页状态是纯内存态（刷新即丢失），Pinia 版保持同样的行为，不额外加持久化。
 */

import { defineStore } from 'pinia'

/**
 * 访问过的路由条目。
 * 运行时会被 `Object.assign({}, route)` 整体复制，
 * 这里放宽成 any[] 里的 any，避免硬编类型导致第二步切换报错。
 */
export type VisitedRoute = any

export interface TabsBarState {
  /** 已访问的路由列表（多标签页） */
  visitedRoutes: VisitedRoute[]
}

export const useTabsBarStore = defineStore('tabsBar', {
  state: (): TabsBarState => ({
    visitedRoutes: [],
  }),

  /**
   * ★ 与原 Vuex 的 getter 一一对应说明：
   *   原 Vuex 的 getter 是 `visitedRoutes`，它是**同名 state 的恒等 getter**。
   *   Pinia 不允许 getter 与 state 字段同名（PINIA_R1002），
   *   因此不再重复定义，直接读 state 字段，值与语义完全等价：
   *
   *   Vuex:  store.getters['tabsBar/visitedRoutes'] →  Pinia: useTabsBarStore().visitedRoutes
   */
  getters: {},

  actions: {
    /**
     * 添加访问过的路由；已存在且 fullPath 不同则整体覆盖。
     * （原 Vuex action `addVisitedRoute` → commit 同名 mutation）
     */
    addVisitedRoute(route: VisitedRoute): void {
      const target = this.visitedRoutes.find((item: VisitedRoute) => item.path === route.path)
      if (target) {
        if (route.fullPath !== target.fullPath) Object.assign(target, route)
        return
      }
      this.visitedRoutes.push(Object.assign({}, route))
    },

    /**
     * 删除单个已访问路由。
     * @returns 删除后的 visitedRoutes 副本
     */
    delVisitedRoute(route: VisitedRoute): VisitedRoute[] {
      this.visitedRoutes.forEach((item: VisitedRoute, index: number) => {
        if (item.path === route.path) this.visitedRoutes.splice(index, 1)
      })
      return [...this.visitedRoutes]
    },

    /**
     * 删除除当前路由外的其它路由（affix 固定标签保留）。
     * @returns 删除后的 visitedRoutes 副本
     */
    delOthersVisitedRoute(route: VisitedRoute): VisitedRoute[] {
      this.visitedRoutes = this.visitedRoutes.filter(
        (item: VisitedRoute) => item.meta.affix || item.path === route.path
      )
      return [...this.visitedRoutes]
    },

    /**
     * 删除当前路由左侧的路由（affix 固定标签保留）。
     * @returns 删除后的 visitedRoutes 副本
     */
    delLeftVisitedRoute(route: VisitedRoute): VisitedRoute[] {
      let index = this.visitedRoutes.length
      this.visitedRoutes = this.visitedRoutes.filter((item: VisitedRoute) => {
        if (item.name === route.name) index = this.visitedRoutes.indexOf(item)
        return item.meta.affix || index <= this.visitedRoutes.indexOf(item)
      })
      return [...this.visitedRoutes]
    },

    /**
     * 删除当前路由右侧的路由（affix 固定标签保留）。
     * @returns 删除后的 visitedRoutes 副本
     */
    delRightVisitedRoute(route: VisitedRoute): VisitedRoute[] {
      let index = this.visitedRoutes.length
      this.visitedRoutes = this.visitedRoutes.filter((item: VisitedRoute) => {
        if (item.name === route.name) index = this.visitedRoutes.indexOf(item)
        return item.meta.affix || index >= this.visitedRoutes.indexOf(item)
      })
      return [...this.visitedRoutes]
    },

    /**
     * 删除全部已访问路由（affix 固定标签保留）。
     * @returns 删除后的 visitedRoutes 副本
     */
    delAllVisitedRoutes(): VisitedRoute[] {
      this.visitedRoutes = this.visitedRoutes.filter((item: VisitedRoute) => item.meta.affix)
      return [...this.visitedRoutes]
    },

    /**
     * 更新已访问路由的信息（同一 path 整体覆盖）。
     * （原 Vuex action `updateVisitedRoute` → commit 同名 mutation）
     */
    updateVisitedRoute(route: VisitedRoute): void {
      this.visitedRoutes.forEach((item: VisitedRoute) => {
        if (item.path === route.path) item = Object.assign(item, route)
      })
    },

    /* ------------------------------------------------------------------ *
     * 以下 5 个是原 Vuex 的「批量操作」action：内部 dispatch 对应的
     * 单个删除 action，然后返回 `{ visitedRoutes }`。
     * 返回结构与原 Vuex **完全一致**，调用方无需改结构体。
     * ------------------------------------------------------------------ */

    /** 删除单个路由（批量版，返回 `{ visitedRoutes }`） */
    async delRoute(route: VisitedRoute): Promise<{ visitedRoutes: VisitedRoute[] }> {
      await this.delVisitedRoute(route)
      return {
        visitedRoutes: [...this.visitedRoutes],
      }
    },

    /** 关闭其它标签页（返回 `{ visitedRoutes }`） */
    async delOthersRoutes(route: VisitedRoute): Promise<{ visitedRoutes: VisitedRoute[] }> {
      await this.delOthersVisitedRoute(route)
      return {
        visitedRoutes: [...this.visitedRoutes],
      }
    },

    /** 关闭左侧标签页（返回 `{ visitedRoutes }`） */
    async delLeftRoutes(route: VisitedRoute): Promise<{ visitedRoutes: VisitedRoute[] }> {
      await this.delLeftVisitedRoute(route)
      return {
        visitedRoutes: [...this.visitedRoutes],
      }
    },

    /** 关闭右侧标签页（返回 `{ visitedRoutes }`） */
    async delRightRoutes(route: VisitedRoute): Promise<{ visitedRoutes: VisitedRoute[] }> {
      await this.delRightVisitedRoute(route)
      return {
        visitedRoutes: [...this.visitedRoutes],
      }
    },

    /** 关闭全部标签页（返回 `{ visitedRoutes }`） */
    async delAllRoutes(route?: VisitedRoute): Promise<{ visitedRoutes: VisitedRoute[] }> {
      await this.delAllVisitedRoutes()
      return {
        visitedRoutes: [...this.visitedRoutes],
      }
    },
  },
})

export default useTabsBarStore
