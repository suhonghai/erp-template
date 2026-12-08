import { describe, it, expect, beforeEach } from "vitest";
import { createPinia, setActivePinia } from "pinia";

import { useRoutesStore } from "@/stores/routes";
import type { RouteItem } from "@/stores/routes";
import { constantRoutes, asyncRoutes } from "@/router";

/**
 * ★ 本文件测的是「后端驱动菜单」的核心链路：
 *   登录 → GET /api/v1/auth/menu → 后端菜单树 → 前端路由 → 侧边栏。
 *
 *   routes store 本身不发请求（请求在 api 层），
 *   它做三件事：
 *     1) setRoutes(permissions)     —— intelligence 模式，按权限过滤静态路由
 *     2) setAllRoutes()             —— all 模式，全部放行
 *     3) setRoutesFromMenu(menuTree)—— ★ 后端驱动，把后端菜单树转成路由
 *
 *   第 3 条里还带一个「引导兜底」：菜单管理页 /system/menu 必须始终可达，
 *   否则管理员没有配菜单的入口 —— 死循环。
 *
 * ★ 已被踩过的坑（本文件重点回归）：
 *   - hidden 必须挂在路由对象**顶层**，不能塞 meta 里（侧边栏读 item.hidden）
 *   - 后端 visible=false 不是「隐藏但可访问」，转换时整个节点被跳过 → 访问 404
 */

/** 收集路由树里所有 path（递归），用于断言"有没有重复注册" */
function collectPaths(routes: RouteItem[]): string[] {
  const result: string[] = [];
  const walk = (list: RouteItem[]) => {
    if (!Array.isArray(list)) return;
    list.forEach((route: RouteItem) => {
      if (!route) return;
      result.push(String(route.path));
      if (Array.isArray(route.children)) walk(route.children);
    });
  };
  walk(routes);
  return result;
}

/** 在路由树里按 path 找第一条（递归，含子路由） */
function findByPath(routes: RouteItem[], path: string): RouteItem | null {
  for (const route of routes || []) {
    if (!route) continue;
    if (route.path === path) return route;
    if (Array.isArray(route.children)) {
      const hit = findByPath(route.children, path);
      if (hit) return hit;
    }
  }
  return null;
}

/** 最小可用的后端菜单节点（目录） */
function dirNode(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    id: 1,
    parentId: 0,
    menuName: "系统管理",
    menuType: "M",
    path: "/system",
    component: "",
    icon: "cog",
    permissionCode: "",
    orderNum: 1,
    visible: true,
    status: "1",
    children: [],
    ...overrides,
  };
}

/** 最小可用的后端菜单节点（菜单） */
function menuNode(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    id: 2,
    parentId: 1,
    menuName: "用户管理",
    menuType: "C",
    path: "/system/user",
    component: "system/user/index",
    icon: "user",
    permissionCode: "system:user:list",
    orderNum: 1,
    visible: true,
    status: "1",
    children: [],
    ...overrides,
  };
}

describe("stores/routes —— 初始状态", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("初始 routes / partialRoutes 都是空数组", () => {
    const store = useRoutesStore();
    expect(store.routes).toEqual([]);
    expect(store.partialRoutes).toEqual([]);
  });
});

describe("stores/routes.setRoutes —— intelligence 模式按权限过滤", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("★ 按 meta.permissions 过滤子路由", async () => {
    const store = useRoutesStore();
    const accessed = await store.setRoutes(["system:user:list"]);

    const system = accessed.find((r: RouteItem) => r.path === "/system");
    expect(system).toBeTruthy();
    expect(system.children.map((c: RouteItem) => c.path)).toEqual(["/system/user"]);
  });

  it("★ 子路由全被过滤掉时整个分组一起隐藏（侧边栏不留空目录）", async () => {
    const store = useRoutesStore();
    const accessed = await store.setRoutes(["nothing:here"]);

    expect(accessed.find((r: RouteItem) => r.path === "/system")).toBeUndefined();
  });

  it("没有权限标识的路由默认放行", async () => {
    const store = useRoutesStore();
    const accessed = await store.setRoutes([]);

    // ★ 首页在 asyncRoutes 里的顶层 path 是 "/"（"index" 是它下面的**相对路径**子路由），
    //   所以这里要按 "/" 找，不是 "/index"。
    expect(accessed.find((r: RouteItem) => r.path === "/")).toBeDefined();
    expect(accessed.find((r: RouteItem) => r.path === "/profile")).toBeDefined();
  });

  it("★ state.routes = constantRoutes + 筛选后的 asyncRoutes", async () => {
    const store = useRoutesStore();
    const accessed = await store.setRoutes(["system:user:list"]);

    expect(store.routes.length).toBe(constantRoutes.length + accessed.length);
    expect(store.routes.slice(0, constantRoutes.length)).toEqual(constantRoutes);
  });

  it("★ setRoutes 不改动 asyncRoutes 本身（不污染源数据）", async () => {
    const before = JSON.stringify(asyncRoutes);
    const store = useRoutesStore();
    await store.setRoutes(["system:user:list"]);
    expect(JSON.stringify(asyncRoutes)).toBe(before);
  });
});

describe("stores/routes.setAllRoutes —— all 模式全部放行", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("★ 系统管理整组不被权限过滤掉（ERP 改造点：不能写死 ['admin']）", async () => {
    // 历史坑：写死 filterAsyncRoutes(asyncRoutes, ['admin'])，
    // 而页面用的是 system:xxx:list 这类细粒度码 → 「系统管理」整组被滤掉 → 白屏
    const store = useRoutesStore();
    const accessed = await store.setAllRoutes();

    const system = accessed.find((r: RouteItem) => r.path === "/system");
    expect(system).toBeTruthy();
    expect(system.children.length).toBe(3);
    expect(system.children.map((c: RouteItem) => c.path)).toEqual([
      "/system/user",
      "/system/role",
      "/system/menu",
    ]);
  });

  it("★ all 模式保留「个人中心」的顶层 hidden（路由注册但侧边栏不显示）", async () => {
    const store = useRoutesStore();
    const accessed = await store.setAllRoutes();

    const profile = accessed.find((r: RouteItem) => r.path === "/profile");
    expect(profile).toBeTruthy();
    // hidden 在**顶层**，不在 meta 里
    expect(profile.hidden).toBe(true);
    expect(profile.meta.hidden).toBeUndefined();
  });

  it("state.routes = constantRoutes + 全部 asyncRoutes", async () => {
    const store = useRoutesStore();
    const accessed = await store.setAllRoutes();
    expect(store.routes.length).toBe(constantRoutes.length + accessed.length);
  });
});

describe("stores/routes.setRoutesFromMenu —— 后端菜单 → 前端路由", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("★ 后端菜单树转成路由，state.routes = constantRoutes + 菜单路由", async () => {
    const store = useRoutesStore();
    const accessed = await store.setRoutesFromMenu([
      dirNode({ children: [menuNode({})] }),
    ]);

    expect(accessed.find((r: RouteItem) => r.path === "/system")).toBeTruthy();
    expect(store.routes.length).toBe(constantRoutes.length + accessed.length);
    expect(store.routes.slice(0, constantRoutes.length)).toEqual(constantRoutes);
  });

  it("★ 菜单里没有「菜单管理」时，用前端静态路由补一条（引导兜底）", async () => {
    const store = useRoutesStore();
    const accessed = await store.setRoutesFromMenu([
      dirNode({ children: [menuNode({})] }),
    ]);

    const menuRoute = findByPath(accessed, "/system/menu");
    expect(menuRoute).toBeTruthy();
    expect(menuRoute.meta.title).toBe("菜单管理");
    // 补的是静态路由，component 是动态 import 函数
    expect(typeof menuRoute.component).toBe("function");
  });

  it("★ 兜底路由优先挂到「系统管理」分组下（与静态菜单结构一致）", async () => {
    const store = useRoutesStore();
    const accessed = await store.setRoutesFromMenu([
      dirNode({ children: [menuNode({})] }),
    ]);

    const system = accessed.find((r: RouteItem) => r.path === "/system");
    expect(system.children.map((c: RouteItem) => c.path)).toContain("/system/menu");
    // 不是顶层裸挂一条
    expect(accessed.find((r: RouteItem) => r.path === "/system/menu")).toBeUndefined();
  });

  it("★ 后端菜单里**已经有**「菜单管理」时不重复补（不会注册两条同名路由）", async () => {
    const store = useRoutesStore();
    const accessed = await store.setRoutesFromMenu([
      dirNode({
        children: [
          menuNode({}),
          menuNode({ id: 3, path: "/system/menu", menuName: "菜单管理" }),
        ],
      }),
    ]);

    const paths = collectPaths(accessed);
    expect(paths.filter((p: string) => p === "/system/menu").length).toBe(1);
  });

  it("★ 深层嵌套里的「菜单管理」也能被找到（findRouteByPath 递归）", async () => {
    const store = useRoutesStore();
    const accessed = await store.setRoutesFromMenu([
      dirNode({
        children: [
          dirNode({
            id: 10,
            path: "/system/sub",
            menuName: "子目录",
            children: [menuNode({ id: 11, path: "/system/menu" })],
          }),
        ],
      }),
    ]);

    const paths = collectPaths(accessed);
    expect(paths.filter((p: string) => p === "/system/menu").length).toBe(1);
  });

  it("★ 菜单里没有「系统管理」分组时，兜底路由挂在顶层", async () => {
    const store = useRoutesStore();
    const accessed = await store.setRoutesFromMenu([
      menuNode({ id: 20, path: "/only-user", menuName: "只有这一个" }),
    ]);

    const top = accessed.find((r: RouteItem) => r.path === "/system/menu");
    expect(top).toBeTruthy();
    expect(top.meta.title).toBe("菜单管理");
  });

  it("★ 空菜单树时仍然补上「菜单管理」兜底（管理员有入口才能配菜单）", async () => {
    const store = useRoutesStore();
    const accessed = await store.setRoutesFromMenu([]);

    expect(accessed.find((r: RouteItem) => r.path === "/system/menu")).toBeTruthy();
  });

  it("★ 顶层 hidden=true：路由仍然注册，侧边栏不显示", async () => {
    const store = useRoutesStore();
    const accessed = await store.setRoutesFromMenu([
      menuNode({
        id: 30,
        path: "/profile",
        menuName: "个人中心",
        component: "profile/index",
      }),
    ]);

    const profile = accessed.find((r: RouteItem) => r.path === "/profile");
    expect(profile).toBeTruthy();
    // ★ hidden 必须在顶层 —— 侧边栏读的是 item.hidden
    expect(profile.hidden).toBe(true);
    expect(profile.meta.hidden).toBeUndefined();
  });

  it("★ visible=false 的菜单**整个被跳过**（不是隐藏但可访问）", async () => {
    const store = useRoutesStore();
    const accessed = await store.setRoutesFromMenu([
      menuNode({ id: 40, path: "/hidden-one", visible: false }),
    ]);

    expect(findByPath(accessed, "/hidden-one")).toBeNull();
  });

  it("★ status=0 的菜单不生成路由", async () => {
    const store = useRoutesStore();
    const accessed = await store.setRoutesFromMenu([
      menuNode({ id: 50, path: "/disabled", status: "0" }),
    ]);

    expect(findByPath(accessed, "/disabled")).toBeNull();
  });

  it("★ 根路径重定向到第一个菜单 + 404 兜底路由都在", async () => {
    const store = useRoutesStore();
    const accessed = await store.setRoutesFromMenu([
      dirNode({ children: [menuNode({})] }),
    ]);

    const root = accessed.find((r: RouteItem) => r.path === "/");
    expect(root).toBeTruthy();
    expect(root.redirect).toBe("/system/user");
    expect(root.hidden).toBe(true);

    expect(accessed.find((r: RouteItem) => r.path === "/:pathMatch(.*)*")).toBeTruthy();
  });

  it("★ 按钮类型（F）不生成路由", async () => {
    const store = useRoutesStore();
    const accessed = await store.setRoutesFromMenu([
      menuNode({ id: 60, path: "/btn", menuType: "F" }),
    ]);

    expect(findByPath(accessed, "/btn")).toBeNull();
  });
});
