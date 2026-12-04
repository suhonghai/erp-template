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

  /* {
    path: "/test",
    component: Layout,
    redirect: "noRedirect",
    children: [
      {
        path: "test",
        name: "Test",
        component: () => import("@/views/test/index"),
        meta: {
          title: "test",
          icon: "marker",
          permissions: ["admin"],
        },
      },
    ],
  }, */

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
        path: "/system/dict",
        name: "SystemDict",
        component: () => import("@/views/system/dict/index.vue"),
        meta: {
          permissions: ["system:dict:list"],
          title: "字典管理",
          icon: "list-ul",
        },
      },
      {
        path: "/system/dict-item",
        name: "SystemDictItem",
        component: () => import("@/views/system/dict/item.vue"),
        hidden: true,
        meta: {
          permissions: ["system:dict-item:list"],
          title: "字典项",
          icon: "list-ul",
          activeMenu: "/system/dict",
        },
      },
      {
        path: "/system/config",
        name: "SystemConfig",
        component: () => import("@/views/system/config/index.vue"),
        meta: {
          permissions: ["system:config:list"],
          title: "参数配置",
          icon: "cogs",
        },
      },
      {
        path: "/system/notice",
        name: "SystemNotice",
        component: () => import("@/views/system/notice/index.vue"),
        meta: {
          permissions: ["system:notice:list"],
          title: "公告管理",
          icon: "bell",
        },
      },
      {
        path: "/system/dept",
        name: "SystemDept",
        component: () => import("@/views/system/dept/index.vue"),
        meta: {
          permissions: ["system:dept:list"],
          title: "部门管理",
          icon: "folder-open",
        },
      },
      {
        path: "/system/post",
        name: "SystemPost",
        component: () => import("@/views/system/post/index.vue"),
        meta: {
          permissions: ["system:post:list"],
          title: "岗位管理",
          icon: "table",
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
    path: "/components",
    component: Layout,
    name: "Components",
    redirect: "/components/erp",
    meta: {
      title: "组件示例",
      icon: "code",
    },
    children: [
      {
        path: "/components/erp",
        name: "ComponentsErp",
        component: () => import("@/views/components/erp.vue"),
        meta: {
          title: "业务通用组件",
          icon: "th-large",
        },
      },
    ],
  },
  {
    path: "/settings",
    component: Layout,
    name: "Settings",
    redirect: "/settings/index",
    meta: {
      title: "系统设置",
      icon: "cogs",
    },
    children: [
      {
        path: "/settings/index",
        name: "SettingsIndex",
        component: () => import("@/views/settings/index.vue"),
        meta: {
          title: "偏好设置",
          icon: "palette",
        },
      },
    ],
  },
  {
    path: "/profile",
    component: Layout,
    name: "Profile",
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
    // ★ ERP 模板改造点：上游示例页面全部还原保留。
    //   这些页面展示的是各种组件的写法（表格 / 表单 / 上传 / 富文本 / 树 / 图标 / 图表 …），
    //   **页面里的数据是静态假数据**，只作参考用；正式开发请用 src/components/erp/ 那套自建组件。
    path: "/examples",
    component: Layout,
    name: "Examples",
    redirect: "/examples/table",
    meta: {
      title: "示例页面",
      icon: "th-large",
    },
    children: [
      {
        path: "/examples/table",
        name: "ExampleTable",
        component: () => import("@/views/examples/table.vue"),
        meta: { title: "表格示例", icon: "table" },
      },
      {
        path: "/examples/form",
        name: "ExampleForm",
        component: () => import("@/views/examples/form.vue"),
        meta: { title: "表单示例", icon: "file-alt" },
      },
      {
        path: "/examples/upload",
        name: "ExampleUpload",
        component: () => import("@/views/examples/upload.vue"),
        meta: { title: "上传下载", icon: "image" },
      },
      {
        path: "/examples/editor",
        name: "ExampleEditor",
        component: () => import("@/views/examples/editor.vue"),
        meta: { title: "富文本编辑器", icon: "edit" },
      },
      {
        path: "/examples/tree",
        name: "ExampleTree",
        component: () => import("@/views/examples/tree.vue"),
        meta: { title: "树形控件", icon: "folder" },
      },
      {
        path: "/examples/icon",
        name: "ExampleIcon",
        component: () => import("@/views/examples/icon.vue"),
        meta: { title: "图标库", icon: "star" },
      },
      {
        path: "/examples/chart",
        name: "ExampleChart",
        component: () => import("@/views/examples/chart.vue"),
        meta: { title: "图表示例", icon: "chart-pie" },
      },
      {
        path: "/examples/statistics",
        name: "ExampleStatistics",
        component: () => import("@/views/examples/statistics.vue"),
        meta: { title: "数据统计", icon: "chart-bar" },
      },
      {
        path: "/examples/permissions",
        name: "ExamplePermissions",
        component: () => import("@/views/examples/permissions.vue"),
        meta: { title: "权限按钮", icon: "lock" },
      },
      {
        path: "/examples/workflow",
        name: "ExampleWorkflow",
        component: () => import("@/views/examples/workflow.vue"),
        meta: { title: "工作流", icon: "code-branch" },
      },
      {
        path: "/examples/order",
        name: "ExampleOrder",
        component: () => import("@/views/examples/order.vue"),
        meta: { title: "订单示例", icon: "shopping-cart" },
      },
      {
        path: "/examples/product",
        name: "ExampleProduct",
        component: () => import("@/views/examples/product.vue"),
        meta: { title: "商品示例", icon: "store" },
      },
      {
        path: "/examples/customer",
        name: "ExampleCustomer",
        component: () => import("@/views/examples/customer.vue"),
        meta: { title: "客户示例", icon: "user" },
      },
      {
        path: "/examples/project",
        name: "ExampleProject",
        component: () => import("@/views/examples/project.vue"),
        meta: { title: "项目示例", icon: "folder" },
      },
      {
        path: "/examples/task",
        name: "ExampleTask",
        component: () => import("@/views/examples/task.vue"),
        meta: { title: "任务示例", icon: "th" },
      },
      {
        path: "/examples/team",
        name: "ExampleTeam",
        component: () => import("@/views/examples/team.vue"),
        meta: { title: "团队示例", icon: "users" },
      },
      {
        path: "/examples/campaign",
        name: "ExampleCampaign",
        component: () => import("@/views/examples/campaign.vue"),
        meta: { title: "活动示例", icon: "marker" },
      },
      {
        path: "/examples/knowledge",
        name: "ExampleKnowledge",
        component: () => import("@/views/examples/knowledge.vue"),
        meta: { title: "知识库示例", icon: "file-code" },
      },
      {
        path: "/examples/calendar",
        name: "ExampleCalendar",
        component: () => import("@/views/examples/calendar.vue"),
        meta: { title: "日历示例", icon: "calendar-alt" },
      },
      {
        path: "/examples/notification",
        name: "ExampleNotification",
        component: () => import("@/views/examples/notification.vue"),
        meta: { title: "通知示例", icon: "bell" },
      },
      {
        path: "/examples/nested",
        name: "ExampleNested",
        component: () => import("@/views/examples/nested.vue"),
        meta: { title: "多级菜单", icon: "folder-open" },
      },
      {
        path: "/examples/settings",
        name: "ExampleSettings",
        component: () => import("@/views/examples/settings.vue"),
        meta: { title: "设置示例", icon: "cog" },
      },
      {
        path: "/examples/help",
        name: "ExampleHelp",
        component: () => import("@/views/examples/help.vue"),
        meta: { title: "帮助示例", icon: "question-circle" },
      },
      {
        path: "/examples/vue3-demo",
        name: "ExampleVue3Demo",
        component: () => import("@/views/examples/vue3Demo/index.vue"),
        meta: { title: "Vue3 示例", icon: "code" },
      },
    ],
  },
  {
    // ★ 主数据（客户/供应商、商品、仓库、计量单位、币种）
    path: "/masterdata",
    component: Layout,
    name: "MasterData",
    redirect: "/masterdata/partner",
    meta: {
      title: "主数据",
      icon: "database",
    },
    children: [
      {
        path: "/masterdata/partner",
        name: "MasterDataPartner",
        component: () => import("@/views/masterdata/partner/index.vue"),
        meta: { title: "客户供应商", icon: "user" },
      },
      {
        path: "/masterdata/item",
        name: "MasterDataItem",
        component: () => import("@/views/masterdata/item/index.vue"),
        meta: { title: "商品管理", icon: "archive" },
      },
      {
        path: "/masterdata/warehouse",
        name: "MasterDataWarehouse",
        component: () => import("@/views/masterdata/warehouse/index.vue"),
        meta: { title: "仓库管理", icon: "folder-open" },
      },
      {
        path: "/masterdata/unit",
        name: "MasterDataUnit",
        component: () => import("@/views/masterdata/unit/index.vue"),
        meta: { title: "计量单位", icon: "box-open" },
      },
      {
        path: "/masterdata/currency",
        name: "MasterDataCurrency",
        component: () => import("@/views/masterdata/currency/index.vue"),
        meta: { title: "币种管理", icon: "money-bill" },
      },
    ],
  },
  {
    // ★ 通用单据引擎
    path: "/document",
    component: Layout,
    name: "Document",
    redirect: "/document/list",
    meta: {
      title: "单据管理",
      icon: "file-code",
    },
    children: [
      {
        path: "/document/list",
        name: "DocumentList",
        component: () => import("@/views/document/list/index.vue"),
        meta: { title: "单据列表", icon: "list-ul" },
      },
      {
        path: "/document/sequence",
        name: "DocumentSequence",
        component: () => import("@/views/document/sequence/index.vue"),
        meta: { title: "编号规则", icon: "bars" },
      },
    ],
  },
  {
    // ★ 通用审批流引擎
    path: "/approval",
    component: Layout,
    name: "Approval",
    redirect: "/approval/task",
    meta: {
      title: "审批流",
      icon: "check-circle",
    },
    children: [
      {
        path: "/approval/template",
        name: "ApprovalTemplate",
        component: () => import("@/views/approval/template/index.vue"),
        meta: { title: "流程模板", icon: "th-large" },
      },
      {
        path: "/approval/instance",
        name: "ApprovalInstance",
        component: () => import("@/views/approval/instance/index.vue"),
        meta: { title: "审批实例", icon: "file-code" },
      },
      {
        path: "/approval/task",
        name: "ApprovalTask",
        component: () => import("@/views/approval/task/index.vue"),
        meta: { title: "我的待办", icon: "bell" },
      },
    ],
  },
  {
    // ★ 开发者工具（代码生成器）
    path: "/tools",
    component: Layout,
    name: "Tools",
    redirect: "/tools/codegen",
    meta: {
      title: "开发者工具",
      icon: "wrench",
    },
    children: [
      {
        path: "/tools/codegen",
        name: "ToolsCodegen",
        component: () => import("@/views/tools/codegen/index.vue"),
        meta: { title: "代码生成器", icon: "code" },
      },
    ],
  },
  {
    path: "/error",
    component: EmptyLayout,
    redirect: "noRedirect",
    name: "Error",
    meta: { title: "错误页", icon: "bug" },
    children: [
      {
        path: "401",
        name: "Error401",
        component: () => import("@/views/401"),
        meta: { title: "401" },
      },
      {
        path: "404",
        name: "Error404",
        component: () => import("@/views/404"),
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
