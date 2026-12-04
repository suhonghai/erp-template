/**
 * @description 3个子配置，通用配置|主题配置|网络配置导出
 *
 * ★ Vite 迁移改造点：由 CommonJS 改为 ESM。
 *   具名导出（export *）保证 `import { tokenName } from "@/config"` 可用；
 *   默认导出保持合并后的完整配置对象（`import defaultSettings from "@/config"`）。
 */
import setting from './setting.config.js'
import theme from './theme.config.js'
import network from './net.config.js'

export * from './setting.config.js'
export * from './theme.config.js'
export * from './net.config.js'

export default { ...setting, ...theme, ...network }
