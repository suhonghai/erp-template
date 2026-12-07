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
/**
 * 判断密码是否符合后端的密码策略。
 *
 * ★ 与后端 `PasswordPolicyValidator` 保持一致：**至少 8 位 + 至少 3 种字符类型**
 *   （数字 / 小写字母 / 大写字母 / 符号）。
 *   之前这里只判 6 位，前端放行、后端拒绝 —— 用户点了才知道密码不合规，
 *   还伴随 3 次无意义重试。
 */
export function isPassword(str: string): boolean {
  if (!str || str.length < 8) return false;
  const types = [/[0-9]/, /[a-z]/, /[A-Z]/, /[^0-9a-zA-Z]/].filter((re) =>
    re.test(str)
  ).length;
  return types >= 3;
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
