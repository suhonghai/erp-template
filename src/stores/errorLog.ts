/**
 * @description Pinia 版「异常捕获的状态拦截」
 *
 * ★ 对应原 Vuex module：`src/store/modules/errorLog.js`
 * ★ 第一阶段产物：只建 store，不动调用方（切换方案见 `src/stores/MIGRATION.md`）。
 */

import { defineStore } from 'pinia'

export interface ErrorLogState {
  /** 收集到的错误日志 */
  errorLogs: any[]
}

export const useErrorLogStore = defineStore('errorLog', {
  state: (): ErrorLogState => ({
    errorLogs: [],
  }),

  /**
   * ★ 与原 Vuex 的 getter 一一对应说明：
   *   原 Vuex 的 getter 是 `errorLogs`，它是**同名 state 的恒等 getter**。
   *   Pinia 不允许 getter 与 state 字段同名（PINIA_R1002），
   *   因此不再重复定义，直接读 state 字段，值与语义完全等价：
   *
   *   Vuex:  store.getters['errorLog/errorLogs'] →  Pinia: useErrorLogStore().errorLogs
   */
  getters: {},

  actions: {
    /** 原 Vuex action `addErrorLog`（内部 commit 同名 mutation）→ Pinia action */
    addErrorLog(errorLog: any): void {
      this.errorLogs.push(errorLog)
    },

    /** 原 Vuex action `clearErrorLog`（内部 commit 同名 mutation）→ Pinia action */
    clearErrorLog(): void {
      this.errorLogs.splice(0)
    },
  },
})

export default useErrorLogStore
