/**
 * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
 * @description 路由拦截状态管理，目前两种模式：all模式与intelligence模式
 */
import { asyncRoutes, constantRoutes } from '@/router'
import { filterAsyncRoutes } from '@/utils/handleRoutes'

const state = () => ({
  routes: [],
  partialRoutes: [],
})
const getters = {
  routes: (state) => state.routes,
  partialRoutes: (state) => state.partialRoutes,
}
const mutations = {
  setRoutes(state, routes) {
    state.routes = constantRoutes.concat(routes)
  },
  setAllRoutes(state, routes) {
    state.routes = constantRoutes.concat(routes)
  },
}
const actions = {
  /**
   * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
   * @description intelligence模式设置路由
   * @param {*} { commit }
   * @param {*} permissions
   * @returns
   */
  async setRoutes({ commit }, permissions) {
    //根据permissions做路由筛选
    let accessedRoutes = filterAsyncRoutes(asyncRoutes, permissions)
    commit('setRoutes', accessedRoutes)
    return accessedRoutes
  },
  /**
   * @description all模式设置路由
   *
   * ★ ERP 模板改造点：后端**没有**菜单下发接口（上游的 /menu/navigate 在本项目不存在），
   * 所以静态路由模式直接使用前端本地定义的 asyncRoutes，不再向后端要菜单。
   * @param {*} { commit }
   * @returns
   */
  async setAllRoutes({ commit }) {
    const accessedRoutes = filterAsyncRoutes(asyncRoutes, ['admin'])
    commit('setAllRoutes', accessedRoutes)
    return accessedRoutes
  },
}
export default { state, getters, mutations, actions }
