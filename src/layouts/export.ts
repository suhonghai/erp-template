/**
 * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
 * @description 公共布局及样式自动引入
 */

// ★ Vite 迁移改造点：webpack/rspack 的 require.context → Vite 的 import.meta.glob
// 自动导入主题文件
import type { App, Component } from "vue";

import.meta.glob("../../styles/themes/*.scss", { eager: true });

/** 布局组件（.vue 文件的默认导出），额外带上 name 字段 */
type LayoutComponent = Component & { name?: string };

/** 布局组件模块 */
type LayoutComponentModule = { default: LayoutComponent };

// 预加载组件，但不立即注册
// 这些组件将在main.js中被注册
const components: Record<string, Component> = {};
const componentModules = import.meta.glob<LayoutComponentModule>(
  "./components/**/*.vue",
  { eager: true }
);
Object.entries(componentModules).forEach(([fileName, componentConfig]) => {
  const component = componentConfig.default;
  if (component?.name) {
    components[component.name] = component;
  }
});

// 创建一个注册函数，接收app实例
export function registerLayoutComponents(app: App) {
  // 注册所有布局组件
  Object.entries(components).forEach(([name, component]) => {
    app.component(name, component);
  });
}
