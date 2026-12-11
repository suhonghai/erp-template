/**
 * @description Pinia 版「登录 / 用户信息 / 登出 / 清除登录态」状态
 *
 * ★ 对应原 Vuex module：`src/store/modules/user.js`
 * ★ Vuex → Pinia 迁移已完成，这里是切换后的 store（不再有 Vuex 副本）。
 *
 * ★ ERP 模板改造点（与原 Vuex 一致）：
 *   后端是 Spring Session 鉴权，登录响应**不返回 token**，而是下发 SESSION cookie。
 *   所以这里的 accessToken 只是「本地已登录」的标记位，真正的凭证在 cookie 里。
 */

import { defineStore } from 'pinia'
import {
  getUserInfo as getUserInfoApi,
  login as loginApi,
  logout as logoutApi,
} from '@/api/user'
import {
  getAccessToken,
  removeAccessToken,
  setAccessToken as persistAccessToken,
} from '@/utils/accessToken'
import { resetRouter } from '@/router'
import { title } from '@/config'
import { ElMessage } from 'element-plus'

/** 登录态标记：后端不下发 token，用常量占位表示「已登录」 */
export const SESSION_TOKEN = 'session'

/**
 * 把 error 收敛成纯字符串摘要。
 * axios error 上的 request(XHR)/response 互相引用，直接交给 console 时
 * Vue Devtools 的 hook 会递归序列化而栈溢出（Maximum call stack size exceeded）。
 */
function safeErrorText(error: unknown): string {
  if (typeof error === 'string') return error
  const e = error as { response?: { data?: { msg?: unknown } }; message?: unknown }
  if (e?.response?.data?.msg) return String(e.response.data.msg)
  if (e?.message) return String(e.message)
  return '未知错误'
}

/**
 * 后端角色 → 前端权限标识映射。
 * 前端路由用 meta.permissions 过滤，约定超级管理员为 admin。
 */
export const ROLE_PERMISSION_MAP: Record<string, string> = {
  SUPER_ADMIN: 'admin',
  ADMIN: 'admin',
}

/**
 * 由后端返回的 platformRoles 推导前端 permissions。
 * @param platformRoles 后端角色集合，如 ["SUPER_ADMIN"]
 * @returns 前端权限标识集合
 */
export function derivePermissions(platformRoles: unknown): string[] {
  if (!Array.isArray(platformRoles) || platformRoles.length === 0) return []
  const permissions: string[] = []
  platformRoles.forEach((role) => {
    const code = String(role || '').trim().toUpperCase()
    if (!code) return
    const permission = ROLE_PERMISSION_MAP[code] || code.toLowerCase()
    if (!permissions.includes(permission)) permissions.push(permission)
  })
  return permissions
}

/**
 * 后端 `/v1/auth/me` 的原始返回结构。
 * 字段名保持 camelCase，页面直接用 `userStore.userInfo?.displayName` 访问。
 */
export interface UserInfo {
  userId?: string
  displayName?: string
  email?: string
  avatarUrl?: string
  /** 登录来源：local / google / github …（后端 AuthMeResponse.oauthProvider） */
  oauthProvider?: string
  platformRoles?: string[]
  /** 后端 RBAC 解析出的权限码，如 system:user:create */
  permissions?: string[]
}

export interface UserState {
  /** 登录态标记（后端不下发 token，这里只是「已登录」标志位） */
  accessToken: string
  username: string
  avatar: string
  /**
   * 前端权限标识集合（路由过滤与 v-permissions 都用它）。
   * = 角色派生标识（admin/user…）+ 后端权限码（system:user:create…）。
   */
  permissions: string[]
  /** 后端 RBAC 权限码原样保留，便于个人中心展示与排查 */
  permissionCodes: string[]
  /** ★ 后端 /v1/auth/me 的原始返回，供页面显示姓名/邮箱/角色 */
  userInfo: UserInfo | null
}

export const useUserStore = defineStore('user', {
  state: (): UserState => ({
    accessToken: getAccessToken() as string,
    username: '',
    avatar: '',
    permissions: [],
    permissionCodes: [],
    userInfo: null,
  }),

  /**
   * ★ 与原 Vuex 的 getter 一一对应说明：
   *   原 Vuex 的 getters 是 `accessToken / username / avatar / permissions`，
   *   它们**全部是同名 state 的恒等 getter**（`state => state.xxx`）。
   *   Pinia 不允许 getter 与 state 字段同名（会触发 PINIA_R1002 诊断，
   *   并且 computed 会把可写的 state 覆盖成只读的），
   *   所以这里**不再重复定义 getter** —— 直接读 state 字段即可，
   *   对外形状与语义完全等价：
   *
   *   Vuex:  store.getters['user/accessToken']    →  Pinia: useUserStore().accessToken
   *   Vuex:  store.getters['user/permissions']    →  Pinia: useUserStore().permissions
   */
  getters: {
    /**
     * 判断是否拥有某个权限码 / 角色标识。
     * 用法：userStore.hasPermission('system:user:create')
     */
    hasPermission: (state) => (code: string): boolean =>
      !!code && (state.permissions.includes(code) || state.permissionCodes.includes(code)),
  },

  actions: {
    /**
     * 原 Vuex mutation `setAccessToken` → Pinia action。
     * 语义完全一致：改 state 字段 + 同步写入 localStorage/sessionStorage。
     */
    setAccessToken(accessToken: string) {
      this.accessToken = accessToken
      persistAccessToken(accessToken)
    },

    /** 原 Vuex mutation `setUsername` → Pinia action。 */
    setUsername(username: string) {
      this.username = username
    },

    /** 原 Vuex mutation `setAvatar` → Pinia action。 */
    setAvatar(avatar: string) {
      this.avatar = avatar
    },

    /**
     * 原 Vuex action `setPermissions`（内部 commit 同名 mutation）→ Pinia action。
     * 参数与行为一致。
     */
    setPermissions(permissions: string[]) {
      this.permissions = permissions
    },

    /** 单独保存后端下发的权限码（个人中心展示 / 调试用） */
    setPermissionCodes(codes: string[]) {
      this.permissionCodes = codes
    },

    /**
     * 登录：成功后写入登录态标记并给出欢迎提示。
     * @returns 恒为 true；接口异常时抛错（与原 Vuex 一致）
     */
    async login(userInfo: Record<string, any>): Promise<boolean> {
      const { data } = await loginApi(userInfo)
      if (!data || !data.userId) {
        ElMessage.error('登录接口异常，未正确返回用户信息')
        throw new Error('登录接口异常')
      }
      // 后端不返回 token：登录成功即代表 SESSION cookie 已经建立
      this.setAccessToken(SESSION_TOKEN)
      const hour = new Date().getHours()
      const thisTime =
        hour < 8
          ? '早上好'
          : hour <= 11
            ? '上午好'
            : hour <= 13
              ? '中午好'
              : hour < 18
                ? '下午好'
                : '晚上好'
      ElMessage.success(`欢迎登录${title}，${thisTime}！`)
      return true
    },

    /**
     * 拉取当前用户信息并写入 store。
     * @returns 前端权限标识集合；失败返回 false（与原 Vuex 一致）
     */
    async getUserInfo(): Promise<string[] | false> {
      try {
        const { data } = await getUserInfoApi()
        if (!data) {
          ElMessage.error('验证失败，请重新登录...')
          return false
        }
        // 后端返回 {userId, displayName, email, avatarUrl, oauthProvider, platformRoles, permissions}
        // 这里映射成前端需要的 {username, avatar, permissions}
        const username = data.userId || data.displayName || ''
        const avatar = data.avatarUrl || ''
        const permissionCodes: string[] = Array.isArray(data.permissions) ? data.permissions : []
        // 角色派生标识（admin/user…）与后端权限码合并 —— 路由 meta 里两种写法都能用
        const permissions = Array.from(
          new Set([...derivePermissions(data.platformRoles), ...permissionCodes])
        )
        // ★ 保留后端原始返回，供页面显示姓名/邮箱/角色
        this.userInfo = {
          userId: data.userId,
          displayName: data.displayName || data.username || '',
          email: data.email || '',
          avatarUrl: data.avatarUrl || '',
          // ★ 别漏这个字段 —— 后端 AuthMeResponse 确实返回 oauthProvider，
          //   漏映射会让「个人中心 → 登录方式」永远显示 local（OAuth 用户也显示 local）
          oauthProvider: data.oauthProvider || 'local',
          platformRoles: Array.isArray(data.platformRoles) ? data.platformRoles : [],
          permissions: permissionCodes,
        }
        this.setPermissionCodes(permissionCodes)
        this.setPermissions(permissions)
        this.setUsername(username)
        this.setAvatar(avatar)
        return permissions
      } catch (error) {
        console.error('获取用户信息失败:', safeErrorText(error))
        ElMessage.error('获取用户信息失败，请重新登录')
        return false
      }
    },

    /**
     * 登出：调后端登出接口 → 清前端登录态 → 重置路由 → 刷新页面。
     */
    /**
     * 登出：清前端登录态 → 重置动态路由 → 调后端登出接口。
     *
     * ★ 这里**不再调 `location.reload()`**：
     *   早期版本用它来清缓存，但整页刷新意味着所有 JS/CSS 重新下载执行 ——
     *   实测要等 2 秒以上才看到登录页，而且会和调用方的 `router.push('/login')`
     *   抢路（reload 把刚跳过去的路由又刷没了）。
     *   现在改成：本地状态同步清掉、路由交给调用方跳转，接口请求放后台。
     */
    async logout(): Promise<void> {
      this.resetAccessToken()
      await resetRouter()
      try {
        await logoutApi()
      } catch (error) {
        // 后端登出是 302 跳回前端首页，这里即使报错也要把前端登录态清掉
        console.warn('登出接口调用失败，仍在前端清理登录态:', safeErrorText(error))
      }
    },

    /**
     * 清除登录态（清权限 + 清 token + 清本地存储）。
     * 与原 Vuex action 完全一致。
     */
    resetAccessToken(): void {
      this.setPermissions([])
      this.setPermissionCodes([])
      this.setAccessToken('')
      this.userInfo = null
      removeAccessToken()
    },
  },
})

export default useUserStore
