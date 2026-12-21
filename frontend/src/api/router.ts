import request from '@/utils/request'

/**
 * ★ 后端**没有**菜单下发接口，路由在前端本地定义
 *   （见 src/router/index.js 的 constantRoutes / asyncRoutes）。
 *   这个接口只是兼容预留，调用会 404。
 */
export function getRouterList(data?: Record<string, any>) {
  return request({
    url: '/menu/navigate',
    method: 'post',
    data,
  })
}
