/// <reference types="vite/client" />

/**
 * Vue 单文件组件的宽松声明。
 *
 * 第一阶段还没装 vue-tsc，TS 无法真正解析 .vue 的模板与 script，
 * 这里只声明「.vue 文件能 import，导出的是一个 Vue 组件」，
 * 保证类型检查阶段不因为 import .vue 直接报错。
 *
 * 第二阶段装上 vue-tsc 后，vue-tsc 会接管 .vue 的类型推断，
 * 这条宽松声明可以保留（vue-tsc 优先使用 SFC 真实类型），也可以删掉。
 */
declare module "*.vue" {
  import type { DefineComponent } from "vue";

  const component: DefineComponent<{}, {}, any>;
  export default component;
}
