import type { Plugin } from "vue";

/**
 * v-permissions 按钮级权限指令。
 *
 * ★ 运行时它是一个「带 install 的指令对象」：
 *   index.js 里 `permissions.install = install`，而 install 会调用
 *   `Vue.directive('permissions', permissions)`。
 *   所以在 Vue 3 里 `app.use(permissions)` 是有效的 ——
 *   app.use 会调用 plugin.install(app)，app 上有 directive 方法。
 *
 *   这个 d.ts 只是把 JS 源码的推断结果（只看得见 mounted/updated，
 *   看不见后面动态挂上去的 install）补完整，不改变任何运行时行为。
 */
declare const permissions: Plugin;

export default permissions;
