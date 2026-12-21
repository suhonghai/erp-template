/**
 * @description 「代码生成机状态管理」状态
 *
 * ★ 状态管理用 Pinia，本文件是全局唯一的 table store。
 */

import { defineStore } from 'pinia'

export interface TableState {
  /** 代码生成机当前选中的表格源码 */
  srcCode: string
}

export const useTableStore = defineStore('table', {
  state: (): TableState => ({
    srcCode: '',
  }),

  getters: {
    /**
     * ★ getter 说明：
     *   `srcTableCode` 是 `srcCode` 的别名 getter，
     *   getter 名与 state 字段名**不冲突**，可以直接定义。
     */
    srcTableCode: (state) => state.srcCode,
  },

  actions: {
    /** 设置代码生成机当前选中的表格源码。 */
    setTableCode(srcCode: string): void {
      this.srcCode = srcCode
    },
  },
})

export default useTableStore
