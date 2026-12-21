/**
 * @description 「异常捕获的状态拦截」状态
 *
 * ★ 状态管理用 Pinia，本文件是全局唯一的 errorLog store。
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
   * ★ getter 说明：
   *   `errorLogs` 是**同名 state 字段**，
   *   Pinia 不允许 getter 与 state 字段同名（PINIA_R1002），
   *   因此不重复定义，直接读 state 字段：
   *
   *   useErrorLogStore().errorLogs
   */
  getters: {},

  actions: {
    /** 追加一条错误日志。 */
    addErrorLog(errorLog: any): void {
      this.errorLogs.push(errorLog)
    },

    /** 清空错误日志。 */
    clearErrorLog(): void {
      this.errorLogs.splice(0)
    },
  },
})

export default useErrorLogStore
