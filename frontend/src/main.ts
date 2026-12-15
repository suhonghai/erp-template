import { createApp } from "vue";
/*
 * ★ Element Plus 的响应式工具类（hidden-xs-only / hidden-md-and-down …）
 *
 *   这些类定义在 element-plus/theme-chalk/display.css 里，而本项目是
 *   **按需自动导入** Element Plus（unplugin-vue-components）——
 *   按需导入只带组件样式，**不会**带进 display.css。
 *   结果就是 `hidden-xs-only` 之类从来没生效过：
 *   393px 下顶栏面包屑没隐藏，被 flex 压成一个「首」字。
 *   → 这里显式引入（该文件只有工具类，无副作用）。
 */
import "element-plus/theme-chalk/display.css";
import { createPinia } from "pinia";
import App from "./App.vue";
import router from "./router";
import plugins from "./plugins";
import { printProjectInfoToConsole } from "@/utils/printInfo";
// 导入布局组件注册函数
import { registerLayoutComponents } from "@/layouts/export";
// 导入 v-permissions 指令（按钮级权限）
import permissions from "../layouts/Permissions";
// 导入事件总线
import eventBus from "@/utils/eventBus";
// 导入配置
import { title } from "@/config";
// 主题色恢复（设置在 localStorage，刷新后仍生效）
import { restorePrimaryColor } from "@/utils/theme";
// ★ ERP 模板改造点：删掉了 mock 引入 —— mock 目录已整体移除（前端连真后端）。

/**
 * @description ★ ERP 模板改造：早期版本是「生产环境默认都使用 mock」——
 *   本模板反过来 —— 生产环境连真后端，mock 默认关闭。
 *   确实要 mock 时设 VUE_APP_MOCK_ENABLE=true。
 */

// 创建应用实例
const app = createApp(App);

/**
 * ★ 清掉 vue-router 写坏的滚动位置（必须在 app.use(router) 之前）
 *
 *   vue-router 保存滚动位置时用的是 JSON.stringify(position)，
 *   而 position 可能是 undefined —— JSON.stringify(undefined) 返回 undefined，
 *   sessionStorage.setItem(key, undefined) 就把**字符串 "undefined"** 存了进去。
 *   下次它读回来看见 "undefined"，JSON.parse("undefined") 直接抛
 *   SyntaxError: "undefined" is not valid JSON（控制台一条红字）。
 *
 *   这里在路由初始化前把这种脏值清掉，读的时候就是干净的。
 */
try {
  for (let i = sessionStorage.length - 1; i >= 0; i--) {
    const key = sessionStorage.key(i);
    if (key && sessionStorage.getItem(key) === "undefined") {
      sessionStorage.removeItem(key);
    }
  }
} catch {
  // 隐私模式下 sessionStorage 可能不可用，忽略
}

// ★ 恢复上次选择的主题色（必须在挂载前设置 CSS 变量，避免首屏闪一下默认蓝）
restorePrimaryColor();

// ★ ERP 模板改造点：Vuex → Pinia
//   ★ createPinia 必须在 app.use(router) **之前** 挂载 ——
//     路由守卫里第一次调 useUserStore() 时需要已激活的 pinia 实例，
//     否则会抛 "no active Pinia"。
app.use(createPinia());

app.use(router);

// 初始化所有插件
plugins(app);

// 注册所有布局组件
registerLayoutComponents(app);

// ★ ERP 模板改造点：注册 `v-permissions` 按钮级权限指令
//   `layouts/Permissions/index.js` 定义了它，但早期版本从来没在 main 里 app.use 过 ——
//   指令未注册 → 用了 v-permissions 的页面会报「Failed to resolve directive: permissions」，
//   而且按钮**不会按权限码隐藏**（权限形同虚设）。
//   全项目有 15 处 v-permissions 用法（views/system/{user,role,menu} + views/profile），必须在这里注册。
//
//   ⚠️ 这里**只能注册一次**：同一个插件对象被 app.use 两次，Vue 会报
//   「[Vue warn]: Plugin has already been applied to target app.」
//   （app.use 内部用 installedPlugins 集合去重，第二次直接告警并跳过安装）。
//   src/plugins/index.ts 里原来的 app.use(ErpPermissions) 就是那第二次，已删除。
app.use(permissions);

// 添加事件总线到全局属性
app.config.globalProperties.$eventBus = eventBus;

// 添加全局标题
app.config.globalProperties.$baseTitle = title;

// 使全局属性在window上也可用
window.$eventBus = eventBus;
window.$baseTitle = title;

// ★ ERP 模板改造点：删掉了「生产环境启用 mock」的逻辑 ——
//   那会让所有接口请求被 mock 拦截，表现为登录报「登录接口异常」
//   （真后端根本没被调用）。本模板前端连真后端，不需要 mock。
// 在控制台打印项目信息
printProjectInfoToConsole();

// 挂载应用
// ★ ERP 模板改造点：挂载点 id 已同步改成 index.html 里的 "erp-app"
app.mount("#erp-app");
