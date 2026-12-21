/**
 * @description 标签页缓存（keep-alive）的组件登记簿
 *
 * ★ 这个功能默认**全部关闭**，需要哪个页面缓存，就在这里把它打开。
 *
 *   `<keep-alive :include="...">` 匹配的是**组件自己的 name**（SFC 里
 *   `defineOptions({ name })` 写的那个），而路由 meta 里放的一直是**路由名**
 *   （后端菜单驱动生成的 `Menu11` / `Menu12` …）。两者永远对不上 →
 *   include 名单命中不到任何组件 → 缓存从未生效 → 切走标签页再切回，
 *   页面实例被重建，表单内容 / 查询条件 / 滚动位置全丢。
 *
 *   所以这里登记的是**组件名**，路由生成时写进 meta.keepAliveName，
 *   keep-alive 的 include 名单再从 meta 里取。
 *
 * ★ 单一真相源
 *
 *   组件名同时存在于两个地方：
 *     · 组件侧：SFC 的 `defineOptions({ name })`
 *     · 路由侧：本表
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

/** 一个页面的缓存登记项 */
export interface KeepAliveEntry {
  /**
   * 组件名 —— 必须和该 SFC 里 `defineOptions({ name })` 写的一致，
   * 否则 keep-alive 的 include 命中不了（测试会拦住这种不一致）。
   */
  name: string;
  /**
   * ★ 是否启用缓存。**默认全部 false**。
   *   需要某个页面在切走标签页后保留状态（表单内容、查询条件、滚动位置），
   *   就把对应那一项改成 true —— 这是唯一的配置入口。
   *   关着的页面不进 include 名单，keep-alive 不会缓存它。
   */
  enabled: boolean;
}

/**
 * 视图文件 → 缓存登记。
 * 只列**会被路由到的业务页面**；不在表里的页面 = 一定不缓存。
 */
export const COMPONENT_NAMES: Record<string, KeepAliveEntry> = {
  "/src/views/index/index.vue": { name: "HomeIndex", enabled: false },
  "/src/views/system/user/index.vue": { name: "SystemUser", enabled: false },
  "/src/views/system/role/index.vue": { name: "SystemRole", enabled: false },
  "/src/views/system/menu/index.vue": { name: "SystemMenu", enabled: false },
  "/src/views/profile/index.vue": { name: "ProfileIndex", enabled: false },
};

/**
 * @description 查某个视图文件登记的组件名（不看开关）
 * @returns 组件名；没登记返回 undefined
 */
export function lookupComponentName(viewKey: string): string | undefined {
  return COMPONENT_NAMES[viewKey]?.name;
}

/**
 * @description 把后端菜单的「组件路径」解析成 keep-alive 用的组件名
 *
 *   后端下发的 component 字段形如：
 *     "system/user/index" / "index/index" / "profile/index"
 *   也可能带 "views/" 前缀或 ".vue" 后缀；目录型菜单是 "Layout"。
 *
 * @param componentPath 后端菜单的 component 字段
 * @returns 组件名；**未登记 / 未开启缓存**时返回 undefined
 *   （undefined = 该页面不进缓存名单，即不缓存）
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
    const entry = COMPONENT_NAMES[key]
    // ★ 只有开关打开的页面才进缓存名单
    if (entry && entry.enabled) return entry.name
  }
  return undefined
}

export default COMPONENT_NAMES;
