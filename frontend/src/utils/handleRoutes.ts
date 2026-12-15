/**
 * @description all模式渲染后端返回路由
 *
 * ★ ERP 模板改造点（Vite）：
 *   早期版本用 `import(`@/${path}`)` 这种**变量式动态 import** 加载后端下发的路由组件。
 *   Vite/Rollup **无法静态分析**这种写法 —— 构建时会告警，运行时也可能加载失败。
 *   改用 `import.meta.glob` 预编译 views 目录，运行时按路径查表：
 *   既能被 Vite 静态分析（每个视图成为独立 chunk），又支持运行时按字符串路径取组件。
 */
import { h } from 'vue'
import { resolveKeepAliveName } from '@/utils/keepAlive'

/** 路由条目：后端下发的结构千差万别，这里统一放宽 */
type RouteItem = any

/** 组件加载器 */
type ViewLoader = () => Promise<unknown>

/**
 * ★ 用**项目根绝对路径**做 glob（Vite 会把 key 解析成 "/src/views/xxx.vue"）。
 *   之前这里写的是相对路径（../views 下的通配），key 会变成 "../views/xxx.vue"，
 *   与下面 resolveView 里的 "/src/..." 查表对不上 —— 永远查不到组件。
 */
const viewModules = import.meta.glob('/src/views/**/*.vue') as Record<string, ViewLoader>

/** 把后端下发的组件路径（如 "views/system/user/index"）映射到已编译的模块。 */
export function resolveView(path: string): ViewLoader | null {
  const normalized = path.replace(/^\/+/, '').replace(/\.vue$/, '')
  const candidates = [
    `/src/${normalized}.vue`,
    `/src/${normalized}/index.vue`,
  ]
  for (const key of candidates) {
    if (viewModules[key]) return viewModules[key]
  }
  return null
}

/**
 * @description 递归转换后端下发的路由（把字符串组件路径换成真实组件）
 * @param asyncRoutes 后端下发的路由数组
 * @returns 转换后的路由数组
 */
export function convertRouter(asyncRoutes: RouteItem[]): RouteItem[] {
  // 处理空值情况
  if (!asyncRoutes || !Array.isArray(asyncRoutes)) {
    console.warn('后端返回的路由格式不正确或为空')
    return []
  }

  return asyncRoutes
    .map((route: RouteItem) => {
      if (!route) return null

      if (route.component) {
        // ★ 动态 import 必须写成带 .vue 后缀的完整路径：
        //   Vite 能静态分析这种写法并打成独立 chunk；
        //   TS 侧也才能通过 env.d.ts 里的 `declare module "*.vue"` 解析到类型。
        if (route.component === 'Layout') {
          route.component = () => import('@/layouts/index.vue')
        } else if (route.component === 'EmptyLayout') {
          route.component = () => import('@/layouts/EmptyLayout.vue')
        } else {
          try {
            const index = route.component.indexOf('views')
            const path = index > 0 ? route.component.slice(index) : `views/${route.component}`
            const loader = resolveView(path)
            if (loader) {
              route.component = loader
            } else {
              console.error(`路由组件未找到: @/${path}`)
              route.component = () => import('@/views/404.vue')
            }
          } catch (err) {
            console.error(`路由组件解析失败: ${route.component}`, err)
            route.component = () => import('@/views/404.vue')
          }
        }
      }

      if (route.children) {
        if (Array.isArray(route.children) && route.children.length) {
          route.children = convertRouter(route.children)
          // 过滤掉空路由
          route.children = route.children.filter((child: RouteItem) => child !== null)
        }
        if (!route.children || route.children.length === 0) delete route.children
      }

      return route
    })
    .filter((route: RouteItem) => route !== null) // 过滤掉无效路由
}

/**
 * @description 判断当前路由是否包含权限
 * @param permissions 权限标识集合
 * @param route 路由条目
 * @returns 是否包含权限
 */
function hasPermission(permissions: string[], route: RouteItem): boolean {
  // 确保permissions是数组
  if (!permissions || !Array.isArray(permissions)) {
    return false
  }

  if (route.meta && route.meta.permissions) {
    return permissions.some((role: string) => route.meta.permissions.includes(role))
  } else {
    return true
  }
}

/**
 * @description intelligence模式根据permissions数组拦截路由
 * @param routes 路由数组
 * @param permissions 权限标识集合
 * @returns 过滤后的路由数组
 */
export function filterAsyncRoutes(routes: RouteItem[], permissions: string[]): RouteItem[] {
  // 处理无效参数
  if (!routes || !Array.isArray(routes)) {
    return []
  }

  if (!permissions || !Array.isArray(permissions)) {
    return []
  }

  const finallyRoutes: RouteItem[] = []
  routes.forEach((route: RouteItem) => {
    if (!route) return

    const item = { ...route }
    if (!hasPermission(permissions, item)) return

    if (item.children && Array.isArray(item.children) && item.children.length) {
      const children = filterAsyncRoutes(item.children, permissions)
      // ★ 子路由全被权限过滤掉时，整个分组一起隐藏，
      //   否则侧边栏会留下一个点不开的空目录（如「系统管理 → 空」）
      if (children.length === 0) return
      item.children = children
    }
    finallyRoutes.push(item)
  })
  return finallyRoutes
}

/* ------------------------------------------------------------------ *
 *  ★ 后端菜单 → 前端路由
 *
 *  后端菜单表结构（GET /api/v1/auth/menu）：
 *    { id, parentId, menuName, menuType, path, component, icon,
 *      permissionCode, orderNum, visible, status, children: [...] }
 *  menuType：M=目录 C=菜单 F=按钮
 *
 *  转换规则：
 *    M（目录）→ 分组路由，component 用 Layout（一级）或透传组件（嵌套）
 *    C（菜单）→ 叶子路由，component 用 import.meta.glob 预编译结果
 *    F（按钮）→ 不是路由，只作为权限标识，不生成路由
 * ------------------------------------------------------------------ */

/** 菜单类型常量 */
const MENU_TYPE_DIRECTORY = 'M'
const MENU_TYPE_MENU = 'C'

/** 嵌套目录用的透传组件（把子路由渲染到上层 Layout 的 router-view 里） */
const ParentView = () => h('router-view')

/**
 * @description 判断节点是否「启用」
 *   后端 status 约定："1" 启用 / "0" 停用；也兼容布尔。
 */
function isEnabledStatus(status: any): boolean {
  if (status === undefined || status === null || status === '') return true
  if (typeof status === 'boolean') return status
  const text = String(status).trim().toLowerCase()
  return !(text === '0' || text === 'false' || text === 'disabled')
}

/**
 * @description 判断节点是否「显示」
 *   visible 可能是 boolean / 0-1 / "0"-"1"，都兼容。
 */
function isVisibleFlag(visible: any): boolean {
  if (visible === undefined || visible === null || visible === '') return true
  if (typeof visible === 'boolean') return visible
  const text = String(visible).trim().toLowerCase()
  return !(text === '0' || text === 'false' || text === 'hidden')
}

/** 路由路径统一成以 / 开头的绝对路径 */
function normalizeRoutePath(path: any): string {
  let result = String(path || '').trim()
  if (!result) return ''
  if (!result.startsWith('/')) result = `/${result}`
  return result
}

/** 路由 meta：标题 / 图标 / 权限标识 */
/**
 * ★ 这些菜单**不在侧边栏显示**，但路由要能访问。
 *
 *   典型场景：「个人中心」这种从头像下拉进入的页面 —— 它不该占侧边栏的位置，
 *   但用户点头像→个人中心必须能跳过去（否则 404）。
 *
 *   ★ 为什么不能用后端的 `visible=false` 来实现：
 *   转换函数里 `if (!isVisibleFlag(node.visible)) return` 会把这类菜单
 *   **整个跳过**，路由根本不会注册 → 访问照样 404。
 *   所以后端照常下发（visible=true，菜单管理里看得见、能随时启用禁用），
 *   由前端在这里补一个 `meta.hidden`，侧边栏就不显示了。
 */
const HIDDEN_IN_MENU_PATHS = ['/profile']

function buildMenuMeta(node: any): RouteItem {
  const meta: RouteItem = {
    title: node.menuName,
    icon: node.icon || '',
  }
  // ★ keepAliveName：标签页缓存（keep-alive）名单的依据。
  //   `<keep-alive :include>` 匹配的是**组件名**，不是路由名 ——
  //   所以这里必须写组件自己的 name（来自 utils/keepAlive.ts 的映射表），
  //   写路由名（Menu11 之类）永远命中不了，缓存等于没开。
  //   映射表里没有的页面 → 不写这个字段 → 该页面不进缓存名单。
  const keepAliveName = resolveKeepAliveName(node.component)
  if (keepAliveName) {
    meta.keepAliveName = keepAliveName
  }
  // ★ 没有权限标识时**不要**放空数组：
  //   filterAsyncRoutes 里 `route.meta.permissions` 为真值（空数组也是真值）
  //   会导致路由被权限过滤误杀。
  if (node.permissionCode) {
    meta.permissions = [String(node.permissionCode)]
  }
  return meta
}

/**
 * ★ 判断某个菜单路径是否要「只在侧边栏隐藏、但路由仍可访问」。
 *
 *   侧边栏菜单项的渲染条件是 `v-if="!item.hidden"` ——
 *   看的是**路由对象顶层的 hidden 属性**，不是 meta.hidden。
 *   所以标记必须加在路由对象上，加在 meta 里不生效（踩过一次：
 *   侧边栏照样显示「个人中心」）。
 */
function isHiddenInMenu(path: string): boolean {
  return !!path && HIDDEN_IN_MENU_PATHS.includes(path)
}

/**
 * @description 解析菜单对应的页面组件
 *   component 字段形如 "system/user/index"（相对 src/views）
 * @param node 菜单节点
 * @returns 组件（解析不到时回退到 404 页）
 */
function resolveMenuComponent(node: any): RouteItem {
  const raw = String(node.component || '').trim()
  if (!raw) {
    console.error(`菜单「${node.menuName}」未配置组件路径，已回退到 404 页`)
    return () => import('@/views/404.vue')
  }
  const normalized = raw.replace(/^\/+/, '').replace(/\.vue$/, '')
  const withViews = normalized.startsWith('views/') ? normalized : `views/${normalized}`
  const loader = resolveView(withViews)
  if (loader) return loader
  console.error(`菜单「${node.menuName}」的组件未找到: @/${withViews}，已回退到 404 页`)
  return () => import('@/views/404.vue')
}

/**
 * @description 把一批菜单节点转成路由
 * @param nodes 菜单节点数组
 * @param topLevel 是否是顶层（顶层节点要挂 Layout）
 */
function convertMenuNodes(nodes: any[], topLevel: boolean): RouteItem[] {
  const result: RouteItem[] = []
  if (!Array.isArray(nodes)) return result

  nodes.forEach((node: any) => {
    if (!node) return
    const type = String(node.menuType || '').toUpperCase()
    // 按钮不是路由
    if (type === 'F') return
    if (!isEnabledStatus(node.status)) return
    if (!isVisibleFlag(node.visible)) return

    const children = Array.isArray(node.children) ? node.children : []

    // 目录 → 分组路由
    if (type === MENU_TYPE_DIRECTORY) {
      const childRoutes = convertMenuNodes(children, false)
      // 空目录不生成路由（否则侧边栏会出现点不开的空项）
      if (!childRoutes.length) return
      const groupPath = normalizeRoutePath(node.path) || `/dir-${node.id}`
      result.push({
        path: groupPath,
        name: `Menu${node.id}`,
        component: topLevel ? () => import('@/layouts/index.vue') : ParentView,
        redirect: childRoutes[0].path,
        meta: buildMenuMeta(node),
        children: childRoutes,
      })
      return
    }

    // 菜单 → 页面路由
    const menuPath = normalizeRoutePath(node.path)
    if (!menuPath) {
      console.error(`菜单「${node.menuName}」没有配置路由路径，已跳过`)
      return
    }
    const view = resolveMenuComponent(node)
    const meta = buildMenuMeta(node)

    if (topLevel) {
      // 顶级菜单也要有 Layout 外壳：
      //   外层路由负责布局，内层用空路径承载页面组件。
      result.push({
        path: menuPath,
        name: `Menu${node.id}`,
        component: () => import('@/layouts/index.vue'),
        meta,
        hidden: isHiddenInMenu(menuPath),
        children: [
          {
            path: '',
            name: `Menu${node.id}View`,
            component: view,
            meta,
          },
        ],
      })
    } else {
      result.push({
        path: menuPath,
        name: `Menu${node.id}`,
        component: view,
        meta,
        hidden: isHiddenInMenu(menuPath),
      })
    }
  })

  return result
}

/**
 * @description 找到第一个「页面路由」的完整路径（用于根路径重定向）
 * @param routes 路由数组
 * @param parentPath 父级路径
 */
function findFirstLeafPath(routes: RouteItem[], parentPath = ''): string {
  for (const route of routes || []) {
    if (!route) continue
    const full = !route.path
      ? parentPath
      : String(route.path).startsWith('/')
        ? String(route.path)
        : `${parentPath}/${route.path}`
    if (route.children && route.children.length) {
      const child = findFirstLeafPath(route.children, full)
      if (child) return child
    } else if (route.component) {
      return full
    }
  }
  return ''
}

/**
 * @description 后端菜单树 → 前端路由数组
 * @param menuTree 后端菜单树
 * @returns 路由数组（可直接 addRoute）
 */
export function convertMenuToRoutes(menuTree: any): RouteItem[] {
  if (!Array.isArray(menuTree) || !menuTree.length) return []
  const routes = convertMenuNodes(menuTree, true)
  if (!routes.length) return []

  // ★ 根路径「/」重定向到第一个菜单（静态路由里是 '/' → '/index'）
  const firstPath = findFirstLeafPath(routes)
  if (firstPath && !routes.some((route: RouteItem) => route.path === '/')) {
    routes.unshift({ path: '/', redirect: firstPath, hidden: true })
  }

  // ★ 兜底 404 路由必须自己补一条：
  //   catch-all（/:pathMatch(.*)*）在静态 asyncRoutes 里，
  //   后端驱动路由时 asyncRoutes 不参与 addRoute —— 不补的话
  //   未匹配到的路径会渲染成白屏。
  routes.push({ path: '/:pathMatch(.*)*', redirect: '/404', hidden: true })

  return routes
}

/**
 * @description 收集路由树里出现过的所有权限标识
 *   「all 模式」用它做兜底过滤 —— 收集全部标识后过滤等价于不过滤，
 *   但保留了 filterAsyncRoutes 的「空分组不渲染」语义。
 * @param routes 路由树
 * @returns 权限标识数组
 */
export function collectRoutePermissions(routes: RouteItem[]): string[] {
  const result = new Set<string>()
  const walk = (list: any[]) => {
    if (!Array.isArray(list)) return
    list.forEach((route: any) => {
      if (!route) return
      const permissions = route.meta && route.meta.permissions
      if (Array.isArray(permissions)) {
        permissions.forEach((code: any) => result.add(String(code)))
      }
      if (Array.isArray(route.children)) walk(route.children)
    })
  }
  walk(routes || [])
  return Array.from(result)
}
