/**
 * @description 判读是否为外链
 * @param path 路径
 * @returns 是否是外链
 */
export function isExternal(path: string): boolean {
  return /^(https?:|mailto:|tel:)/.test(path)
}

/**
 * @description 校验密码是否小于6位
 * @param str 密码
 * @returns 是否满足长度要求
 */
/**
 * 判断密码是否符合后端的密码策略。
 *
 * ★ 与后端 `PasswordPolicyValidator` 逐字对齐：
 *   - 长度 8 ~ 128（Java String.length = JS string.length，均按 UTF-16 计）
 *   - 至少 3 种字符类型：小写字母 / 大写字母 / 数字 / 非字母数字（符号）
 *   - 字符分类用 Unicode 属性（Java 的 Character.isLowerCase/isUpperCase/isDigit/isLetterOrDigit）：
 *     中文等 Unicode 字母**不算符号**（是字母，但不属于大小写/数字/符号任何一类），
 *     与后端「`!Character.isLetterOrDigit` 才算符号」保持一致。
 */
export function isPassword(str: string): boolean {
  if (typeof str !== "string" || str.length < 8 || str.length > 128) return false;
  const types = [
    /\p{Ll}/u, // 小写字母（Character.isLowerCase）
    /\p{Lu}/u, // 大写字母（Character.isUpperCase）
    /\p{Nd}/u, // 数字（Character.isDigit）
  ].filter((re) => re.test(str)).length;
  // 非字母数字字符才算符号；逐字符判断（surrogate pair 也不误判）
  const hasSymbol = Array.from(str).some((ch) => !/[\p{L}\p{Nd}]/u.test(ch));
  return types + (hasSymbol ? 1 : 0) >= 3;
}

/**
 * @description 判断是否是字符串
 * @param str 待判断值
 * @returns 是否是字符串
 */
export function isString(str: any): boolean {
  return typeof str === 'string' || str instanceof String
}

/**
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
 * @description 判断是否是手机号
 * @param str 手机号
 * @returns 是否是合法手机号
 */
export function isPhone(str: string): boolean {
  const reg = /^1\d{10}$/
  return reg.test(str)
}
