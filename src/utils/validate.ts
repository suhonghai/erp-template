/**
 * @author zxwk1998  （不想保留author可删除）
 * @description 判读是否为外链
 * @param path 路径
 * @returns 是否是外链
 */
export function isExternal(path: string): boolean {
  return /^(https?:|mailto:|tel:)/.test(path)
}

/**
 * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
 * @description 校验密码是否小于6位
 * @param str 密码
 * @returns 是否满足长度要求
 */
export function isPassword(str: string): boolean {
  return str.length >= 6
}

/**
 * @author zxwk1998  （不想保留author可删除）
 * @description 判断是否是字符串
 * @param str 待判断值
 * @returns 是否是字符串
 */
export function isString(str: any): boolean {
  return typeof str === 'string' || str instanceof String
}

/**
 * @author zxwk1998  （不想保留author可删除）
 * @description 判断是否是数组
 * @param arg 待判断值
 * @returns 是否是数组
 */
export function isArray(arg: any): boolean {
  if (typeof Array.isArray === 'undefined') {
    return Object.prototype.toString.call(arg) === '[object Array]'
  }
  return Array.isArray(arg)
}

/**
 * @author zxwk1998  （不想保留author可删除）
 * @description 判断是否是手机号
 * @param str 手机号
 * @returns 是否是合法手机号
 */
export function isPhone(str: string): boolean {
  const reg = /^1\d{10}$/
  return reg.test(str)
}
