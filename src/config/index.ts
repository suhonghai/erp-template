/**
 * @description 3个子配置，通用配置|主题配置|网络配置导出
 *
 * ★ Vite 迁移改造点：由 CommonJS 改为 ESM。
 *   具名导出（export *）保证 `import { tokenName } from "@/config"` 可用；
 *   默认导出保持合并后的完整配置对象（`import defaultSettings from "@/config"`）。
 *
 * ★ TypeScript 改造点：子配置用**无扩展名**导入，
 *   这样 setting.config.js → setting.config.ts 改名时不用改这里的引用。
 */
import setting from './setting.config'
import theme from './theme.config'
import network from './net.config'

export * from './setting.config'
export * from './theme.config'
export * from './net.config'

export default { ...setting, ...theme, ...network }
