import { describe, it, expect, vi } from "vitest";
import {
  resolveView,
  filterAsyncRoutes,
  convertRouter,
  collectRoutePermissions,
  convertMenuToRoutes,
} from "@/utils/handleRoutes";

/**
 * ★ import.meta.glob 在 vitest 下是可以用的（vitest 走 vite 的转换管线），
 *   所以 resolveView 能真实测到 —— 这里不用 mock 掉 glob。
 */

describe("handleRoutes.resolveView —— 组件路径解析", () => {
  it("★ 能解析到真实的 views 组件", () => {
    const loader = resolveView("views/system/user/index");
    expect(loader).toBeTruthy();
    expect(typeof loader).toBe("function");
  });

  it("★ resolveView 要求路径带 views/ 前缀（调用方负责补）", () => {
    // resolveMenuComponent 会先补上 "views/" 前缀再调 resolveView，
    // 所以裸路径 "system/user/index" 查不到是**预期行为**
    expect(resolveView("system/user/index")).toBeNull();
    expect(resolveView("views/system/user/index")).toBeTruthy();
  });

  it("解析带 .vue 后缀的路径", () => {
    expect(resolveView("views/system/user/index.vue")).toBeTruthy();
  });

  it("解析带前导斜杠的路径", () => {
    expect(resolveView("/views/system/user/index")).toBeTruthy();
  });

  it("解析目录形式（xxx → xxx/index.vue）", () => {
    expect(resolveView("views/system/user")).toBeTruthy();
  });

  it("★ 解析不存在的路径返回 null（而不是抛异常）", () => {
    expect(resolveView("views/not/exist/page")).toBeNull();
    expect(resolveView("")).toBeNull();
    expect(resolveView("views/")).toBeNull();
  });

  it("★ glob 的 key 用的是项目根绝对路径（历史 bug：相对路径永远查不到）", () => {
    // 早期版本写的是相对路径 glob，key 变成 "../views/xxx.vue"，
    // 与 resolveView 里的 "/src/..." 查表对不上 —— 永远查不到组件。
    expect(resolveView("views/index/index")).toBeTruthy();
    expect(resolveView("views/login/index")).toBeTruthy();
  });

  it("返回的 loader 能真正加载出组件", async () => {
    const loader = resolveView("views/system/user/index");
    expect(loader).toBeTruthy();
    const mod: any = await loader!();
    expect(mod).toBeTruthy();
    expect(mod.default || mod).toBeTruthy();
  });
});

describe("handleRoutes.filterAsyncRoutes —— 权限过滤", () => {
  const routes = [
    {
      path: "/system",
      meta: { title: "系统管理" },
      children: [
        { path: "/system/user", meta: { permissions: ["system:user:list"] } },
        { path: "/system/role", meta: { permissions: ["system:role:list"] } },
      ],
    },
    { path: "/index", meta: { title: "首页" } },
  ];

  it("没有权限标识的路由默认放行", () => {
    const result = filterAsyncRoutes(routes as any, []);
    expect(result.map((r: any) => r.path)).toContain("/index");
  });

  it("按 meta.permissions 过滤", () => {
    const result = filterAsyncRoutes(routes as any, ["system:user:list"]);
    const system = result.find((r: any) => r.path === "/system");
    expect(system.children.map((c: any) => c.path)).toEqual(["/system/user"]);
  });

  it("★ 子路由全被过滤掉时整个分组一起隐藏（不留空目录）", () => {
    const result = filterAsyncRoutes(routes as any, ["nothing:here"]);
    expect(result.map((r: any) => r.path)).not.toContain("/system");
  });

  it("参数非法时返回空数组", () => {
    expect(filterAsyncRoutes(null as any, ["admin"])).toEqual([]);
    expect(filterAsyncRoutes(routes as any, null as any)).toEqual([]);
  });
});

describe("handleRoutes.collectRoutePermissions", () => {
  it("递归收集所有权限标识并去重", () => {
    const routes = [
      {
        path: "/a",
        meta: { permissions: ["p1"] },
        children: [{ path: "/a/b", meta: { permissions: ["p1", "p2"] } }],
      },
    ];
    expect(collectRoutePermissions(routes as any).sort()).toEqual(["p1", "p2"]);
  });

  it("空输入返回空数组", () => {
    expect(collectRoutePermissions([])).toEqual([]);
    expect(collectRoutePermissions(null as any)).toEqual([]);
  });
});

describe("handleRoutes.convertRouter", () => {
  it("空输入返回空数组", () => {
    expect(convertRouter(null as any)).toEqual([]);
    expect(convertRouter([])).toEqual([]);
  });

  it("★ Layout 关键字映射到 layouts 组件", () => {
    const result = convertRouter([{ path: "/x", component: "Layout" }] as any);
    expect(typeof result[0].component).toBe("function");
  });

  it("★ 找不到组件时回退到 404（而不是留个坏路径）", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = convertRouter([
      { path: "/x", component: "views/not/exist/page" },
    ] as any);
    expect(typeof result[0].component).toBe("function");
    spy.mockRestore();
  });
});

describe("handleRoutes.convertMenuToRoutes —— 后端菜单 → 前端路由", () => {
  const menuTree = [
    {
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
      children: [
        {
          id: 2,
          menuName: "用户管理",
          menuType: "C",
          path: "/system/user",
          component: "system/user/index",
          permissionCode: "system:user:list",
          visible: true,
          status: "1",
        },
      ],
    },
  ];

  it("把菜单树转成路由数组", () => {
    const routes = convertMenuToRoutes(menuTree as any);
    expect(routes.length).toBeGreaterThan(0);
    const system = routes.find((r: any) => r.path === "/system");
    expect(system).toBeTruthy();
    expect(system.children[0].path).toBe("/system/user");
  });

  it("★ 菜单类型 F（按钮）不生成路由", () => {
    const routes = convertMenuToRoutes([
      { id: 9, menuName: "新增用户", menuType: "F", path: "/x", visible: true, status: "1" },
    ] as any);
    // 只会多出根重定向与 404 兜底，没有 /x
    expect(routes.some((r: any) => r.path === "/x")).toBe(false);
  });

  it("★ status=0 的菜单不生成路由", () => {
    const routes = convertMenuToRoutes([
      {
        id: 3,
        menuName: "停用的菜单",
        menuType: "C",
        path: "/off",
        component: "system/user/index",
        visible: true,
        status: "0",
      },
    ] as any);
    expect(routes.some((r: any) => r.path === "/off")).toBe(false);
  });

  it("★ visible=false 的菜单不生成路由", () => {
    const routes = convertMenuToRoutes([
      {
        id: 4,
        menuName: "隐藏的菜单",
        menuType: "C",
        path: "/hidden",
        component: "system/user/index",
        visible: false,
        status: "1",
      },
    ] as any);
    expect(routes.some((r: any) => r.path === "/hidden")).toBe(false);
  });

  it("★ 空目录不生成路由（侧边栏不留点不开的空项）", () => {
    const routes = convertMenuToRoutes([
      {
        id: 5,
        menuName: "空目录",
        menuType: "M",
        path: "/empty",
        visible: true,
        status: "1",
        children: [],
      },
    ] as any);
    expect(routes.some((r: any) => r.path === "/empty")).toBe(false);
  });

  it("★ 没有 permissionCode 时 meta 里不写空的 permissions 数组", () => {
    // 空数组也是真值，会被 filterAsyncRoutes 误杀
    const routes = convertMenuToRoutes([
      {
        id: 6,
        menuName: "无权限码菜单",
        menuType: "C",
        path: "/noperm",
        component: "system/user/index",
        visible: true,
        status: "1",
      },
    ] as any);
    const leaf = routes.find((r: any) => r.path === "/noperm");
    const target = leaf.children?.[0] ?? leaf;
    expect(target.meta.permissions).toBeUndefined();
  });

  it("★ 总是补上 404 兜底路由", () => {
    const routes = convertMenuToRoutes(menuTree as any);
    expect(routes.some((r: any) => r.path === "/:pathMatch(.*)*")).toBe(true);
  });

  it("空输入返回空数组", () => {
    expect(convertMenuToRoutes([])).toEqual([]);
    expect(convertMenuToRoutes(null as any)).toEqual([]);
  });
});
