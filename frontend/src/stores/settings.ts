/**
 * @description 「全局配置状态管理」（布局 / 头部 / 侧边栏 / 多标签页开关等）
 *
 * ★ 状态管理用 Pinia，本文件是全局唯一的 settings store。
 */

import { defineStore } from 'pinia'
import defaultSettings from '@/config'

const { tabsBar, logo, layout, header, themeBar } = defaultSettings

/**
 * ★ localStorage 持久化：
 *   在**模块加载时**读一次 `erp-theme`，
 *   用它覆盖默认的 tabsBar / layout / header；
 *   写入 localStorage 的动作在 `ErpTheme` 组件里，不在本 store，
 *   所以这里**只读不写**。
 *
 * ★ 容错：老版本存的 JSON 可能是坏数据 / 非对象 ——
 *   这里直接 JSON.parse 会把整个应用炸掉（store 是启动时加载的）。
 *   解析失败一律退回空对象，让应用照常启动。
 */
function readStoredTheme(): Record<string, any> {
  try {
    const raw = localStorage.getItem('erp-theme')
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return parsed as Record<string, any>
  } catch {
    return {}
  }
}

const theme = readStoredTheme()

export interface SettingsState {
  /** 是否显示多标签页 */
  tabsBar: boolean
  /** logo 图标名称（remixIcon） */
  logo: string
  /** 侧边栏是否折叠 */
  collapse: boolean
  /** 布局模式：horizontal / vertical */
  layout: string
  /** 头部模式：fixed / none（见 theme.config.ts，注意是字符串不是布尔） */
  header: string
  /** 设备类型：desktop / mobile */
  device: string
  /** 是否显示主题切换按钮 */
  themeBar: boolean
  /**
   * ★ 手机端抽屉菜单是否展开（≤1023px 时侧边栏收进抽屉）
   *
   *   和 `collapse` 分开：
   *     collapse —— 电脑端「图标窄条」折叠；
   *     mobileMenuOpen —— 手机端「抽屉拉出 / 收起」。
   *   两者若混用一个状态，手机上「打开抽屉」的同时
   *   菜单也会被压成图标窄条，抽屉里只剩一列图标。
   */
  mobileMenuOpen: boolean
}

export const useSettingsStore = defineStore('settings', {
  state: (): SettingsState => ({
    tabsBar: (theme as any).tabsBar || tabsBar,
    logo,
    collapse: false,
    layout: (theme as any).layout || layout,
    header: (theme as any).header || header,
    device: 'desktop',
    themeBar,
    mobileMenuOpen: false,
  }),

  /**
   * ★ getter 说明：
   *   `collapse / device / header / layout / logo / tabsBar / themeBar` 这几个字段
   *   都是**同名 state 字段**，
   *   Pinia 不允许 getter 与 state 字段同名（会触发 PINIA_R1002 诊断，
   *   并且 computed 会把可写的 state 覆盖成只读的），
   *   所以这里**不重复定义 getter** —— 直接读 state 字段即可：
   *
   *   useSettingsStore().collapse
   *   useSettingsStore().layout
   *   useSettingsStore().device
   */
  getters: {},

  actions: {
    /** 切换布局（空值不生效） */
    changeLayout(layout: string): void {
      if (layout) this.layout = layout
    },

    /** 切换头部显示（fixed / none） */
    changeHeader(header: string): void {
      if (header) this.header = header
    },

    /**
     * 切换多标签页显示。
     * ★ 注意：这里必须允许 false ——
     *   写成 `if (tabsBar) this.tabsBar = tabsBar` 会让「关掉标签页」永远不生效。
     */
    changeTabsBar(tabsBar: boolean): void {
      this.tabsBar = !!tabsBar
    },

    /** 折叠状态取反 */
    changeCollapse(): void {
      this.collapse = !this.collapse
    },

    /** 折叠侧边栏 */
    foldSideBar(): void {
      this.collapse = true
    },

    /** 展开侧边栏 */
    openSideBar(): void {
      this.collapse = false
    },

    /** 切换设备类型 */
    toggleDevice(device: string): void {
      this.device = device
    },

    /** 展开手机端抽屉菜单 */
    openMobileMenu(): void {
      this.mobileMenuOpen = true
    },

    /** 收起手机端抽屉菜单 */
    closeMobileMenu(): void {
      this.mobileMenuOpen = false
    },

    /** 切换手机端抽屉菜单 */
    toggleMobileMenu(): void {
      this.mobileMenuOpen = !this.mobileMenuOpen
    },
  },
})

export default useSettingsStore
