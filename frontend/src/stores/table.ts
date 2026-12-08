/**
 * @description Pinia 版「代码生成机状态管理」
 *
 * ★ 对应原 Vuex module：`src/store/modules/table.js`
 * ★ 第一阶段产物：只建 store，不动调用方（切换方案见 `src/stores/MIGRATION.md`）。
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
     * ★ 与原 Vuex 的 getter 完全一致：
     *   原 Vuex: `srcTableCode: (state) => state.srcCode`
     *   这里 getter 名与 state 字段名**不冲突**，可以直接定义。
     *
     *   Vuex:  store.getters['table/srcTableCode'] →  Pinia: useTableStore().srcTableCode
     */
    srcTableCode: (state) => state.srcCode,
  },

  actions: {
    /** 原 Vuex action `setTableCode`（内部 commit 同名 mutation）→ Pinia action */
    setTableCode(srcCode: string): void {
      this.srcCode = srcCode
    },
  },
})

export default useTableStore
