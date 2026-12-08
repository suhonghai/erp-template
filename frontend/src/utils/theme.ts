/**
 * 主题色工具
 *
 * ★ 背景：上游模板的「主题风格」只切换 body 上的 class（vue-admin-better-theme-xxx），
 *   但仓库里并没有对应的 CSS，实际点了一点变化都没有。
 *   这里改成真正生效的做法：直接改 Element Plus 的 CSS 变量
 *   （--el-color-primary 及其 light-3…light-9 / dark-2 派生色）。
 *
 *   派生规则与 Element Plus 源码一致：light-N = 主色与白色按 N*10% 混合，
 *   dark-2 = 主色与黑色按 20% 混合。
 */

export interface ThemePreset {
  name: string
  label: string
  primary: string
}

/** 内置主题风格（名字沿用上游的 default / green / glory，避免旧配置失效） */
export const THEME_PRESETS: ThemePreset[] = [
  { name: 'default', label: '经典蓝', primary: '#409eff' },
  { name: 'green', label: '绿荫草场', primary: '#00b96b' },
  { name: 'glory', label: '荣耀典藏', primary: '#c9a227' },
]

const STORAGE_KEY = 'vue-admin-better-theme'

/** #rrggbb → [r, g, b] */
function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '')
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value
  const num = parseInt(full, 16)
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
}

function toHex(rgb: [number, number, number]): string {
  return '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
}

/** 按比例把两个颜色混合（weight 是第二个颜色的占比） */
function mix(colorA: string, colorB: string, weight: number): string {
  const a = hexToRgb(colorA)
  const b = hexToRgb(colorB)
  return toHex([
    a[0] + (b[0] - a[0]) * weight,
    a[1] + (b[1] - a[1]) * weight,
    a[2] + (b[2] - a[2]) * weight,
  ])
}

/**
 * 应用主色到整个文档（Element Plus 的按钮、链接、选中态、标签都会跟着变）。
 * @param primary 形如 #409eff
 */
export function applyPrimaryColor(primary: string): void {
  const root = document.documentElement
  root.style.setProperty('--el-color-primary', primary)
  // ★ Element Plus 把 --el-color-primary-rgb 写死在 :root 里（形如 "64, 158, 255"），
  //   很多组件用它派生半透明色（rgba(var(--el-color-primary-rgb), .1) 之类）——
  //   不一起改的话，按钮 hover、边框、浅色背景这些还是旧颜色。
  const [r, g, b] = hexToRgb(primary)
  root.style.setProperty('--el-color-primary-rgb', `${r}, ${g}, ${b}`)
  for (let i = 1; i <= 9; i += 1) {
    // light-3 是浅色按钮/hover，light-9 是表头底色，全部按 Element 的比例派生
    root.style.setProperty(`--el-color-primary-light-${i}`, mix(primary, '#ffffff', i * 0.1))
  }
  root.style.setProperty('--el-color-primary-dark-2', mix(primary, '#000000', 0.2))
}

/** 供页面持久化用：写回上游约定的那个 localStorage key */
export function saveThemePreference(preference: {
  name: string
  layout: string
  header: string
  tabsBar: boolean
}): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(preference))
}

/** 读取已保存的主题偏好（没有则返回 null） */
export function loadThemePreference(): {
  name?: string
  layout?: string
  header?: string
  tabsBar?: boolean
} | null {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/**
 * 应用启动时恢复主题色。
 * main.ts 里调用一次 —— 否则刷新页面后主色会掉回默认蓝。
 */
export function restorePrimaryColor(): void {
  const saved = loadThemePreference()
  const preset = THEME_PRESETS.find((item) => item.name === saved?.name) || THEME_PRESETS[0]
  applyPrimaryColor(preset.primary)
}
