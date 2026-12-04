/**
 * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
 * @description all模式渲染后端返回路由
 *
 * ★ ERP 模板改造点（Vite）：
 *   上游用 `import(`@/${path}`)` 这种**变量式动态 import** 加载后端下发的路由组件。
 *   Vite/Rollup **无法静态分析**这种写法 —— 构建时会告警，运行时也可能加载失败。
 *   改用 `import.meta.glob` 预编译 views 目录，运行时按路径查表：
 *   既能被 Vite 静态分析（每个视图成为独立 chunk），又支持运行时按字符串路径取组件。
 */

/** 路由条目：后端下发的结构千差万别，这里统一放宽 */
type RouteItem = any

/** 组件加载器 */
type ViewLoader = () => Promise<unknown>

const viewModules = import.meta.glob('../views/**/*.vue') as Record<string, ViewLoader>

/** 把后端下发的组件路径（如 "views/system/user/index"）映射到已编译的模块。 */
function resolveView(path: string): ViewLoader | null {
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
        if (route.component === 'Layout') {
          route.component = () => import('@/layouts')
        } else if (route.component === 'EmptyLayout') {
          route.component = () => import('@/layouts/EmptyLayout')
        } else {
          try {
            const index = route.component.indexOf('views')
            const path = index > 0 ? route.component.slice(index) : `views/${route.component}`
            const loader = resolveView(path)
            if (loader) {
              route.component = loader
            } else {
              console.error(`路由组件未找到: @/${path}`)
              route.component = () => import('@/views/404')
            }
          } catch (err) {
            console.error(`路由组件解析失败: ${route.component}`, err)
            route.component = () => import('@/views/404')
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
 * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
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
 * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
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
    if (hasPermission(permissions, item)) {
      if (item.children && Array.isArray(item.children)) {
        item.children = filterAsyncRoutes(item.children, permissions)
      }
      finallyRoutes.push(item)
    }
  })
  return finallyRoutes
}
