/**
 * @description router全局配置，如有必要可分文件抽离，其中asyncRoutes只有在intelligence模式下才会用到，vip文档中已提供路由的基础图标与小清新图标的配置方案，请仔细阅读
 */

import { createRouter, createWebHashHistory } from "vue-router";
import Layout from "@/layouts/index.vue";
import EmptyLayout from "@/layouts/EmptyLayout.vue";
import { publicPath } from "@/config";
import { resolveKeepAliveName } from "@/utils/keepAlive";

/**
 * ★ 标签页缓存的 meta 片段
 *
 *   keep-alive 的 include 名单靠**组件名**匹配（见 utils/keepAlive.ts），
 *   而「哪个页面要缓存」是**按需配置**的：那里 enabled 为 true 的页面
 *   才会出现在这里；一个都没开时，meta 里就不会有 keepAliveName 这个键。
 */
const keepAliveMeta = (componentPath) => {
  const name = resolveKeepAliveName(componentPath);
  return name ? { keepAliveName: name } : {};
};

export const constantRoutes = [
  {
    path: "/login",
    name: "Login",
    component: () => import("@/views/login/index.vue"),
    hidden: true,
  },
  {
    path: "/register",
    name: "Register",
    component: () => import("@/views/register/index.vue"),
    hidden: true,
  },
  {
    path: "/401",
    name: "401",
    component: () => import("@/views/401.vue"),
    hidden: true,
  },
  {
    path: "/404",
    name: "404",
    component: () => import("@/views/404.vue"),
    hidden: true,
  },
  /**
   * ★ 兜底路由（404 页）必须放在**常量路由**里，不能等动态路由注册完再补。
   *
   *   原因：vue-router 的**首次解析**发生在 app.use(router) 的那一刻，
   *   而业务路由（后端菜单驱动）是登录之后才 addRoute 进去的 ——
   *   首次解析 "/system/user" 这类路径时路由表里一条都匹配不上，
   *   vue-router 就会报 [VUE_ROUTER_R0004] No match found for location。
   *   （守卫里的 next({...to}) 是守卫**执行完**才触发的补救，来不及消除这条警告。）
   *
   *   这里用一条「不带 redirect 的兜底路由」占位：
   *     · 首次解析一定能匹配上 → 不再报 R0004；
   *     · 守卫拿到权限后 addRoute 补上真正的业务路由，再 return {...to} 重新导航，
   *       最终渲染的仍然是目标页面（不是 404）。
   *
   *   ⚠️ 两个坑：
   *     1) **不能写 redirect**（redirect: "/404"）：重定向发生在守卫之前，
   *        守卫拿到的 to.path 会变成 "/404"，用户直接被甩到 404 页；
   *     2) **不能写 name**：守卫里 return { ...to } 会带上 to.name，
   *        有 name 的话 vue-router 按名字重新解析 → 又回到这条兜底路由 → 死循环。
   *        （没有 name 才会按 path 解析，addRoute 之后就能命中真正的页面路由。）
   */
  {
    path: "/:pathMatch(.*)*",
    component: () => import("@/views/404.vue"),
    hidden: true,
  },
];

export const asyncRoutes = [
  {
    path: "/",
    component: Layout,
    redirect: "/index",
    children: [
      {
        path: "index",
        name: "Index",
        component: () => import("@/views/index/index.vue"),
        meta: {
          title: "首页",
          icon: "home",
          ...keepAliveMeta("index/index"),
        },
      },
    ],
  },
  {
    path: "/system",
    component: Layout,
    name: "System",
    redirect: "/system/user",
    meta: {
      title: "系统管理",
      icon: "cog",
    },
    children: [
      {
        path: "/system/user",
        name: "SystemUser",
        component: () => import("@/views/system/user/index.vue"),
        meta: {
          permissions: ["system:user:list"],
          title: "用户管理",
          icon: "user",
          ...keepAliveMeta("system/user/index"),
        },
      },
      {
        path: "/system/role",
        name: "SystemRole",
        component: () => import("@/views/system/role/index.vue"),
        meta: {
          permissions: ["system:role:list"],
          title: "角色权限",
          icon: "shield",
          ...keepAliveMeta("system/role/index"),
        },
      },
      {
        // ★ 后端驱动路由：菜单管理页。
        //   这里保留静态定义有两个作用：
        //     1) 后端菜单接口不可用时的**兜底**路由；
        //     2) 菜单表里「组件路径」字段的取值参考（如 system/menu/index）。
        path: "/system/menu",
        name: "SystemMenu",
        component: () => import("@/views/system/menu/index.vue"),
        meta: {
          permissions: ["system:menu:list"],
          title: "菜单管理",
          icon: "list-ul",
          ...keepAliveMeta("system/menu/index"),
        },
      },
    ],
  },
  {
    // ★ 个人中心：页面与接口都保留，但**不出现在侧边栏**。
    //   侧边栏菜单由后端 sys_menu 表驱动；这里的静态路由只负责保证
    //   /profile 能正常跳转（否则 404），hidden 用于前端兜底模式下也不显示。
    path: "/profile",
    component: Layout,
    name: "Profile",
    hidden: true,
    redirect: "/profile/index",
    meta: {
      title: "个人中心",
      icon: "user",
    },
    children: [
      {
        path: "/profile/index",
        name: "ProfileIndex",
        component: () => import("@/views/profile/index.vue"),
        meta: {
          title: "个人中心",
          icon: "user",
          ...keepAliveMeta("profile/index"),
        },
      },
    ],
  },
  {
    // ★ 错误页：保留 401 / 404，同样不在侧边栏显示。
    path: "/error",
    component: EmptyLayout,
    redirect: "noRedirect",
    name: "Error",
    hidden: true,
    meta: { title: "错误页", icon: "bug" },
    children: [
      {
        path: "401",
        name: "Error401",
        component: () => import("@/views/401.vue"),
        meta: { title: "401" },
      },
      {
        path: "404",
        name: "Error404",
        component: () => import("@/views/404.vue"),
        meta: { title: "404" },
      },
    ],
  },
  {
    path: "/:pathMatch(.*)*",
    redirect: "/404",
    hidden: true,
  },
];

const router = createRouter({
  history: createWebHashHistory(publicPath),
  routes: constantRoutes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) {
      return savedPosition;
    } else {
      return { top: 0 };
    }
  },
});

/**
 * ★ 固定路由（常量路由）的名字白名单：
 *   resetRouter 只能删动态注册的路由，不能把 /login /register /401 /404 删掉。
 *   （早期只保留 name==='Login'，而 /login 当时根本没写 name，导致 /401、/404
 *   具名路由在退出登录后被删且无法恢复。）
 */
const FIXED_ROUTE_NAMES = new Set(["Login", "Register", "401", "404"]);

export function resetRouter() {
  // 注意：所有动态路由路由必须带有name属性，否则可能会不能完全重置干净
  try {
    router.getRoutes().forEach((route) => {
      const { name } = route;
      if (name && !FIXED_ROUTE_NAMES.has(name)) {
        router.hasRoute(name) && router.removeRoute(name);
      }
    });
  } catch (error) {
    // 强制刷新浏览器，不要用这种方式
    window.location.reload();
  }
}

export default router;
