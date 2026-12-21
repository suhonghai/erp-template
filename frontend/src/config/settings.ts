/**
 * @description 3个子配置，通用配置|主题配置|网络配置
 *
 * ★ 本文件是 ESM。
 */
import config from './index'

//默认配置
const { setting, theme, network } = config as any

export default Object.assign({}, setting, theme, network)
