/**
 * @description 「路由拦截状态管理」（all 模式与 intelligence 模式）
 *
 * ★ 状态管理用 Pinia，本文件是全局唯一的 routes store。
 */

import { defineStore } from 'pinia'
import { asyncRoutes, constantRoutes } from '@/router'
import {
  collectRoutePermissions,
  convertMenuToRoutes,
  filterAsyncRoutes,
} from '@/utils/handleRoutes'

/**
 * 路由条目类型。
 * `@/router` 是 .js 文件，没有类型信息，这里放宽成 any[]，
 * 避免硬编导致类型报错。
 */
export type RouteItem = any

export interface RoutesState {
  /** constantRoutes + 筛选后的 asyncRoutes */
  routes: RouteItem[]
  /** 预留给按需加载的局部路由 */
  partialRoutes: RouteItem[]
}

/**
 * ★ 公共页面：所有登录用户都能访问，不依赖后端菜单 / 角色权限配置。
 *   目前是：首页（/）、个人中心（/profile，隐藏在侧边栏，通过头像入口进入）。
 */
const PUBLIC_ROUTE_PATHS = ["/", "/profile"];

/**
 * @description 在路由树里查找某个 path 的路由（含子路由）
 * @param routes 路由树
 * @param path 目标路径
 */
function findRouteByPath(routes: RouteItem[], path: string): RouteItem | null {
  for (const route of routes || []) {
    if (!route) continue
    if (route.path === path) return route
    if (Array.isArray(route.children)) {
      const hit = findRouteByPath(route.children, path)
      if (hit) return hit
    }
  }
  return null
}

/**
 * @description 保证「菜单管理」页面在路由树里存在
 *   后端菜单表里已经有 → 不动；没有 → 用前端静态路由补一条。
 * @param routes 由后端菜单生成的路由数组（原地修改）
 */
function ensureMenuManageRoute(routes: RouteItem[]): void {
  const MENU_MANAGE_PATH = '/system/menu'
  if (!Array.isArray(routes)) return
  if (findRouteByPath(routes, MENU_MANAGE_PATH)) return

  const staticRoute = findRouteByPath(asyncRoutes, MENU_MANAGE_PATH)
  if (!staticRoute) return

  // 优先挂到「系统管理」分组下（与静态菜单结构一致）
  const systemGroup = routes.find((route: RouteItem) => route.path === '/system')
  if (systemGroup && Array.isArray(systemGroup.children)) {
    systemGroup.children.push({ ...staticRoute })
    return
  }
  routes.push({ ...staticRoute })
}

export const useRoutesStore = defineStore('routes', {
  state: (): RoutesState => ({
    routes: [],
    partialRoutes: [],
  }),

  /**
   * ★ getter 说明：
   *   `routes / partialRoutes` 都是**同名 state 字段**，
   *   Pinia 不允许 getter 与 state 字段同名（PINIA_R1002），
   *   因此不重复定义，直接读 state 字段：
   *
   *   useRoutesStore().routes
   *   useRoutesStore().partialRoutes
   */
  getters: {},

  actions: {
    /**
     * intelligence 模式设置路由：按 permissions 过滤 asyncRoutes。
     * @returns 筛选后的 asyncRoutes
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
     * ★ 这里**不做权限过滤** —— 收集 asyncRoutes 里出现过的
     *   全部权限标识后再过滤，等价于「全部放行」，但保留了 filterAsyncRoutes
     *   的「子路由被清空的分组一起隐藏」语义。
     *   （若写死 filterAsyncRoutes(asyncRoutes, ['admin'])，而各页面的
     *     meta.permissions 是 system:xxx:list 这类细粒度码，
     *     结果会把「系统管理」整组过滤掉 —— 用作兜底时会白屏。）
     * @returns 筛选后的 asyncRoutes
     */
    async setAllRoutes(): Promise<RouteItem[]> {
      const accessedRoutes = filterAsyncRoutes(
        asyncRoutes,
        collectRoutePermissions(asyncRoutes)
      )
      this.routes = constantRoutes.concat(accessedRoutes)
      return accessedRoutes
    },

    /**
     * ★ 公共页面路由：后端没有给当前用户配置任何菜单 / 权限时使用。
     *   只放行首页、个人中心这类无需权限的页面，绝不回退到全量后台菜单。
     * @returns 公共页面路由数组
     */
    async setPublicRoutes(): Promise<RouteItem[]> {
      const publicRoutes = filterAsyncRoutes(asyncRoutes, []).filter(
        (route: RouteItem) => PUBLIC_ROUTE_PATHS.includes(route.path)
      );
      this.routes = constantRoutes.concat(publicRoutes);
      return publicRoutes;
    },

    /**
     * ★ 后端驱动路由：根据后端下发的菜单树生成路由。
     *   菜单节点结构见 utils/handleRoutes.ts 的 convertMenuToRoutes。
     * @param menuTree 后端菜单树（GET /api/v1/auth/menu 的返回）
     * @returns 生成出来的路由数组（可直接 router.addRoute）
     */
    async setRoutesFromMenu(menuTree: any): Promise<RouteItem[]> {
      const accessedRoutes = convertMenuToRoutes(menuTree)
      // ★ 引导兜底：菜单管理页必须始终可达。
      //   后端菜单表刚建好时往往还没配「菜单管理」这条菜单，
      //   而管理员正是要靠这个页面去配菜单 —— 没有它就成了死循环。
      //   所以后端菜单里没有它时，用前端静态路由里的那一条补上
      //   （优先挂到「系统管理」分组下，跟静态菜单结构保持一致）。
      ensureMenuManageRoute(accessedRoutes)
      this.routes = constantRoutes.concat(accessedRoutes)
      return accessedRoutes
    },
  },
})

export default useRoutesStore
