import request from '@/utils/request'

/**
 * ★ ERP 模板改造点：
 *   早期版本用这个接口从后端拉取动态菜单（/menu/navigate），
 *   但本项目的后端**没有**菜单下发接口，路由改为前端本地定义
 *   （见 src/router/index.js 的 constantRoutes / asyncRoutes）。
 *   这里保留文件仅为兼容历史引用，调用会 404。
 */
export function getRouterList(data?: Record<string, any>) {
  return request({
    url: '/menu/navigate',
    method: 'post',
    data,
  })
}
