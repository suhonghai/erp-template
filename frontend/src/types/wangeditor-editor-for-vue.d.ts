/**
 * ★ wangEditor v5 的 Vue3 封装类型补充。
 *
 *   为什么需要这个文件：
 *   `@wangeditor/editor-for-vue` 的类型声明文件实际存在于
 *   `dist/src/index.d.ts`，但它的 package.json 没有把这个路径写进
 *   `exports` 字段 —— TypeScript 遵循 `exports` 解析（moduleResolution: Bundler），
 *   于是找不到声明文件，只能报 TS7016「隐式 any」。
 *
 *   社区常见解法是 `declare module "xxx";`（整个变 any），
 *   但那样就丢掉了类型价值。这里手写一份**最小但真实**的类型，
 *   覆盖我们实际用到的 API：Editor / Toolbar 两个组件，
 *   以及编辑器的 getHtml / setHtml / enable / disable / destroy。
 */
declare module "@wangeditor/editor-for-vue" {
  import type { DefineComponent } from "vue";

  /** wangEditor 编辑器实例（我们实际用到的部分） */
  export interface EditorInstance {
    /** 取当前 HTML */
    getHtml(): string;
    /** 设置 HTML */
    setHtml(html: string): void;
    /** 取纯文本 */
    getText(): string;
    /** 启用编辑 */
    enable(): void;
    /** 禁用编辑（只读 / 禁用都走这个） */
    disable(): void;
    /** 销毁实例 */
    destroy(): void;
  }

  /** 编辑器组件 */
  export const Editor: DefineComponent<{
    modelValue?: string;
    mode?: "default" | "simple";
    defaultConfig?: Record<string, unknown>;
    style?: Record<string, string | number>;
  }>;

  /** 工具栏组件 */
  export const Toolbar: DefineComponent<{
    editor?: EditorInstance | null;
    mode?: "default" | "simple";
    defaultConfig?: Record<string, unknown>;
  }>;
}
