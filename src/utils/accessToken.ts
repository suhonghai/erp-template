import { storage, tokenTableName } from '@/config'

/**
 * @description 获取 accessToken
 * @returns 存储的 token 字符串；未登录时为 null
 */
export function getAccessToken(): string | null {
  if (storage) {
    if ('localStorage' === storage) {
      return localStorage.getItem(tokenTableName)
    } else if ('sessionStorage' === storage) {
      return sessionStorage.getItem(tokenTableName)
    } else {
      return localStorage.getItem(tokenTableName)
    }
  } else {
    return localStorage.getItem(tokenTableName)
  }
}

/**
 * @description 存储 accessToken
 * @param accessToken token 字符串
 */
export function setAccessToken(accessToken: string): void {
  if (storage) {
    if ('localStorage' === storage) {
      localStorage.setItem(tokenTableName, accessToken)
    } else if ('sessionStorage' === storage) {
      sessionStorage.setItem(tokenTableName, accessToken)
    } else {
      localStorage.setItem(tokenTableName, accessToken)
    }
  } else {
    localStorage.setItem(tokenTableName, accessToken)
  }
}

/**
 * @description 移除 accessToken
 */
export function removeAccessToken(): void {
  if (storage) {
    if ('localStorage' === storage) {
      localStorage.removeItem(tokenTableName)
    } else if ('sessionStorage' === storage) {
      sessionStorage.clear()
    } else {
      localStorage.removeItem(tokenTableName)
    }
  } else {
    localStorage.removeItem(tokenTableName)
  }
}
