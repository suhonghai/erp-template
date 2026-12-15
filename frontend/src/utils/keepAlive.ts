/**
 * @description 标签页缓存（keep-alive）用的「视图文件 → 组件名」映射
 *
 * ★ 为什么要这张表？
 *
 *   `<keep-alive :include="...">` 匹配的是**组件自己的 name**（SFC 里
 *   `defineOptions({ name })` 写的那个），而路由 meta 里放的一直是**路由名**
 *   （后端菜单驱动生成的 `Menu11` / `Menu12` …）。两者永远对不上 →
 *   include 名单命中不到任何组件 → 缓存从未生效 → 切走标签页再切回，
 *   页面实例被重建，表单内容 / 查询条件 / 滚动位置全丢。
 *
 * ★ 单一真相源
 *
 *   组件名同时存在于两个地方：
 *     · 组件侧：SFC 的 `defineOptions({ name })`
 *     · 路由侧：本表（生成路由 meta.keepAliveName 时查它）
 *   两处各写一份必然会走偏，所以：
 *     · **本表 = 路由侧真相源**；
 *     · SFC 的 defineOptions = 组件侧真相源；
 *     · 两者由 `src/utils/keepAlive.test.ts` 的一致性测试守住
 *       （改了 SFC 的 name 忘了改表 → 测试变红）。
 *
 * ★ key = 视图文件的**绝对路径**（以 /src/views 开头），
 *   与 `import.meta.glob('/src/views 全目录通配 .vue')` 拿到的 key 完全一致，
 *   测试里可以直接一一对照。
 */

/**
 * 视图文件 → 组件名。
 * 只列**会被路由到的业务页面**；不在表里的页面 = 不缓存。
 */
export const COMPONENT_NAMES: Record<string, string> = {
  "/src/views/index/index.vue": "HomeIndex",
  "/src/views/system/user/index.vue": "SystemUser",
  "/src/views/system/role/index.vue": "SystemRole",
  "/src/views/system/menu/index.vue": "SystemMenu",
  "/src/views/profile/index.vue": "ProfileIndex",
}

/**
 * @description 把后端菜单的「组件路径」解析成 keep-alive 用的组件名
 *
 *   后端下发的 component 字段形如：
 *     "system/user/index" / "index/index" / "profile/index"
 *   也可能带 "views/" 前缀或 ".vue" 后缀；目录型菜单是 "Layout"。
 *
 * @param componentPath 后端菜单的 component 字段
 * @returns 组件名；解析不到（目录 / 未登记的页面）时返回 undefined
 *   （undefined = 该页面不进缓存名单）
 */
export function resolveKeepAliveName(componentPath?: unknown): string | undefined {
  if (!componentPath) return undefined
  const raw = String(componentPath).trim()
  // 目录 / 空布局不是页面组件，不缓存
  if (!raw || raw === "Layout" || raw === "EmptyLayout" || raw === "ParentView") {
    return undefined
  }

  let normalized = raw.replace(/^\/+/, "").replace(/\.vue$/, "")
  if (normalized.startsWith("views/")) normalized = normalized.slice("views/".length)
  if (!normalized) return undefined

  // 与 resolveView 的候选顺序保持一致：先 xxx.vue，再 xxx/index.vue
  const candidates = [
    `/src/views/${normalized}.vue`,
    `/src/views/${normalized}/index.vue`,
  ]
  for (const key of candidates) {
    const name = COMPONENT_NAMES[key]
    if (name) return name
  }
  return undefined
}

export default COMPONENT_NAMES
