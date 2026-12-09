/**
 * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
 * @description router全局配置，如有必要可分文件抽离，其中asyncRoutes只有在intelligence模式下才会用到，vip文档中已提供路由的基础图标与小清新图标的配置方案，请仔细阅读
 */

import { createRouter, createWebHashHistory } from "vue-router";
import Layout from "@/layouts/index.vue";
import EmptyLayout from "@/layouts/EmptyLayout.vue";
import { publicPath } from "@/config";

export const constantRoutes = [
  {
    path: "/login",
    component: () => import("@/views/login/index.vue"),
    hidden: true,
  },
  {
    path: "/register",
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
          affix: true,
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
        },
      },
      {
        // ★ 后端驱动路由改造：菜单管理页。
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

export function resetRouter() {
  // 注意：所有动态路由路由必须带有name属性，否则可能会不能完全重置干净
  try {
    router.getRoutes().forEach((route) => {
      const { name } = route;
      if (name && name !== "Login") {
        router.hasRoute(name) && router.removeRoute(name);
      }
    });
  } catch (error) {
    // 强制刷新浏览器，不要用这种方式
    window.location.reload();
  }
}

export default router;
