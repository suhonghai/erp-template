import { useUserStore } from '@/stores/user'

/**
 * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
 * @description 检查权限
 *
 * ★ Pinia 迁移改造点：原 Vuex 写法 `store.getters['user/permissions']`
 *   改为在函数内部调用 `useUserStore()`（运行时调用，Pinia 已安装，安全）。
 * @param value 需要的权限标识数组
 * @returns 是否拥有其中任意一个权限
 */
export default function checkPermission(value: string[]): boolean {
  if (value && value instanceof Array && value.length > 0) {
    const userStore = useUserStore()
    const permissions = userStore.permissions
    const permissionPermissions = value

    return permissions.some((role) => {
      return permissionPermissions.includes(role)
    })
  } else {
    return false
  }
}
