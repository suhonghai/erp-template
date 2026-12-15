/**
 * @description keep-alive 组件名一致性测试
 *
 * ★ 守住的核心不变量：
 *
 *   1) 映射表（utils/keepAlive.ts，路由侧真相源）里的每一项，
 *      对应 SFC 的 `defineOptions({ name })`（组件侧真相源）必须**完全一致**；
 *      改了 SFC 的 name 忘了改表 → 这里变红。
 *
 *   2) 所有**会被路由到的业务页面**都必须在映射表里；
 *      漏一个 → 那个页面的 meta.keepAliveName 为空 → 永远不进缓存名单。
 *
 *   3) 组件名全局唯一（重名会让 include 名单指向错误的组件）。
 *
 *   4) 后端菜单的 component 字段能正确解析出组件名，
 *      且 convertMenuToRoutes 生成的路由 meta 上确实带上了 keepAliveName。
 */
import { describe, expect, it } from "vitest"
import { COMPONENT_NAMES, resolveKeepAliveName } from "@/utils/keepAlive"
import { convertMenuToRoutes } from "@/utils/handleRoutes"

/** 所有视图 SFC（eager 引入，直接读 default.name） */
const viewModules = import.meta.glob("/src/views/**/*.vue", { eager: true }) as Record<
  string,
  { default: { name?: string } }
>

/**
 * 不是「业务页面」的视图文件：
 *   · 登录 / 注册 / 错误页 —— 本来就不该缓存
 *   · MobileActionSheet —— 页面内使用的子组件，不是路由页面
 */
const NON_PAGE_VIEWS = new Set([
  "/src/views/login/index.vue",
  "/src/views/register/index.vue",
  "/src/views/401.vue",
  "/src/views/404.vue",
  "/src/views/system/MobileActionSheet.vue",
])

describe("keepAlive.COMPONENT_NAMES —— 视图文件 → 组件名", () => {
  it("映射表里的每个视图文件都存在，且 SFC 的 name 与映射值一致", () => {
    const mismatches: string[] = []
    const missing: string[] = []

    Object.entries(COMPONENT_NAMES).forEach(([file, expectedName]) => {
      const mod = viewModules[file]
      if (!mod) {
        missing.push(file)
        return
      }
      const actual = mod.default?.name
      if (actual !== expectedName) {
        mismatches.push(`${file}: SFC name=${actual} ≠ 映射表 ${expectedName}`)
      }
    })

    expect(missing).toEqual([])
    expect(mismatches).toEqual([])
  })

  it("所有会被路由到的业务页面都在映射表里", () => {
    const pageFiles = Object.keys(viewModules)
      .filter((file) => !NON_PAGE_VIEWS.has(file))
      .sort()
    const mappedFiles = Object.keys(COMPONENT_NAMES).sort()

    // 漏登记的页面：新增业务页面后忘了加进 COMPONENT_NAMES
    expect(pageFiles.filter((file) => !mappedFiles.includes(file))).toEqual([])
    // 映射表里登记了但文件已经不存在
    expect(mappedFiles.filter((file) => !pageFiles.includes(file))).toEqual([])
  })

  it("组件名全局唯一（避免 include 名单指向错误的组件）", () => {
    const names = Object.values(COMPONENT_NAMES)
    expect(new Set(names).size).toBe(names.length)
  })

  it("每个映射项的 SFC 都真的定义了 name（不是靠文件名推断）", () => {
    Object.entries(COMPONENT_NAMES).forEach(([file, expectedName]) => {
      expect(viewModules[file]?.default?.name).toBe(expectedName)
    })
  })
})

describe("keepAlive.resolveKeepAliveName —— 后端菜单 component → 组件名", () => {
  it("解析后端实际下发的 component 字段", () => {
    expect(resolveKeepAliveName("system/user/index")).toBe("SystemUser")
    expect(resolveKeepAliveName("system/role/index")).toBe("SystemRole")
    expect(resolveKeepAliveName("system/menu/index")).toBe("SystemMenu")
    expect(resolveKeepAliveName("index/index")).toBe("HomeIndex")
    expect(resolveKeepAliveName("profile/index")).toBe("ProfileIndex")
  })

  it("兼容 views/ 前缀、.vue 后缀与前导斜杠", () => {
    expect(resolveKeepAliveName("views/system/user/index")).toBe("SystemUser")
    expect(resolveKeepAliveName("views/system/user/index.vue")).toBe("SystemUser")
    expect(resolveKeepAliveName("/views/system/user/index")).toBe("SystemUser")
    expect(resolveKeepAliveName("system/user/index.vue")).toBe("SystemUser")
  })

  it("目录 / 未知页面 / 空值 → undefined（不缓存）", () => {
    expect(resolveKeepAliveName("Layout")).toBeUndefined()
    expect(resolveKeepAliveName("EmptyLayout")).toBeUndefined()
    expect(resolveKeepAliveName("unknown/page/index")).toBeUndefined()
    expect(resolveKeepAliveName("")).toBeUndefined()
    expect(resolveKeepAliveName(undefined)).toBeUndefined()
    expect(resolveKeepAliveName(null)).toBeUndefined()
  })
})

describe("handleRoutes.convertMenuToRoutes —— 路由 meta 上的 keepAliveName", () => {
  const menuTree = [
    {
      id: 1,
      parentId: null,
      menuName: "首页",
      menuType: "M",
      path: "/",
      component: "Layout",
      visible: true,
      status: "1",
      children: [
        {
          id: 2,
          parentId: 1,
          menuName: "首页",
          menuType: "C",
          path: "/index",
          component: "index/index",
          visible: true,
          status: "1",
          children: [],
        },
      ],
    },
    {
      id: 10,
      parentId: null,
      menuName: "系统管理",
      menuType: "M",
      path: "/system",
      component: "Layout",
      visible: true,
      status: "1",
      children: [
        {
          id: 11,
          parentId: 10,
          menuName: "用户管理",
          menuType: "C",
          path: "/system/user",
          component: "system/user/index",
          visible: true,
          status: "1",
          children: [],
        },
      ],
    },
    {
      id: 111,
      parentId: null,
      menuName: "个人中心",
      menuType: "C",
      path: "/profile",
      component: "profile/index",
      visible: true,
      status: "1",
      children: [],
    },
  ]

  /** 递归收集所有路由的 meta */
  function collectMetas(routes: any[]): any[] {
    const metas: any[] = []
    ;(routes || []).forEach((route: any) => {
      if (!route) return
      if (route.meta) metas.push(route.meta)
      if (Array.isArray(route.children)) metas.push(...collectMetas(route.children))
    })
    return metas
  }

  it("叶子路由的 meta 带上组件名，目录路由不带", () => {
    const routes = convertMenuToRoutes(menuTree as any)
    const metas = collectMetas(routes)
    const names = metas.map((m) => m.keepAliveName).filter(Boolean)

    expect(names).toContain("HomeIndex")
    expect(names).toContain("SystemUser")
    expect(names).toContain("ProfileIndex")
    // 目录（Layout）本身不是可缓存的业务组件
    expect(metas.some((m) => m.keepAliveName === undefined)).toBe(true)
  })
})
