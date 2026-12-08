/**
 * 全局类型声明。
 *
 * 这里只放「全局作用域」的类型（window 扩展、全局常量等），
 * 业务相关的接口类型放在 src/types/api.d.ts。
 */

export {};

declare global {
  /** main.js 挂到 window 上的全局属性 */
  interface Window {
    /** 全局事件总线（mitt 实例） */
    $eventBus: any;
    /** 全局标题 */
    $baseTitle: string;
    /**
     * IE 专有的 ActiveXObject 构造函数。
     * 现代浏览器没有它，src/plugins/support.ts 用它来检测 IE 并弹升级提示。
     */
    ActiveXObject?: unknown;
  }

  /** 运行时注入的全局常量 */
  const VUE_APP_TITLE: string;
  const VUE_APP_AUTHOR: string;
  const VUE_APP_UPDATE_TIME: string;
}
