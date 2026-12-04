/**
 * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
 * @description 格式化时间
 * @param time 时间戳 / Date 对象
 * @param cFormat 格式化模板，默认 '{y}-{m}-{d} {h}:{i}:{s}'
 * @returns 格式化后的时间字符串；无参数时返回 null
 */
export function parseTime(time: any, cFormat?: string): string | null {
  if (arguments.length === 0) {
    return null
  }
  const format = cFormat || '{y}-{m}-{d} {h}:{i}:{s}'
  let date: Date
  if (typeof time === 'object') {
    date = time
  } else {
    if (typeof time === 'string' && /^[0-9]+$/.test(time)) {
      time = parseInt(time)
    }
    if (typeof time === 'number' && time.toString().length === 10) {
      time = time * 1000
    }
    date = new Date(time)
  }
  const formatObj: Record<string, any> = {
    y: date.getFullYear(),
    m: date.getMonth() + 1,
    d: date.getDate(),
    h: date.getHours(),
    i: date.getMinutes(),
    s: date.getSeconds(),
    a: date.getDay(),
  }
  const time_str = format.replace(/{(y|m|d|h|i|s|a)+}/g, (result, key) => {
    let value = formatObj[key]
    if (key === 'a') {
      return ['日', '一', '二', '三', '四', '五', '六'][value]
    }
    if (result.length > 0 && value < 10) {
      value = `0${value}`
    }
    return value || 0
  })
  return time_str
}

/**
 * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
 * @description 格式化时间（相对时间）
 * @param time 时间戳
 * @param option 可选的格式化模板
 * @returns 相对时间描述或格式化后的时间字符串
 */
export function formatTime(time: any, option?: string): string {
  if (`${time}`.length === 10) {
    time = parseInt(time) * 1000
  } else {
    time = +time
  }
  const d = new Date(time)
  const now = Date.now()

  const diff = (now - d.getTime()) / 1000

  if (diff < 30) {
    return '刚刚'
  } else if (diff < 3600) {
    // less 1 hour
    return `${Math.ceil(diff / 60)}分钟前`
  } else if (diff < 3600 * 24) {
    // less 1 day
    return `${Math.ceil(diff / 3600)}小时前`
  } else if (diff < 3600 * 24 * 2) {
    return '1天前'
  }
  if (option) {
    return parseTime(time, option) as string
  } else {
    return `${d.getMonth() + 1}月${d.getDate()}日${d.getHours()}时${d.getMinutes()}分`
  }
}

/**
 * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
 * @description 将url请求参数转为json格式
 * @param url 带 query 的 url
 * @returns query 参数对象
 */
export function paramObj(url: string): any {
  const search = url.split('?')[1]
  if (!search) {
    return {}
  }
  return JSON.parse(`{"${decodeURIComponent(search).replace(/"/g, '\\"').replace(/&/g, '","').replace(/=/g, '":"').replace(/\+/g, ' ')}"}`)
}

/**
 * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
 * @description 父子关系的数组转换成树形结构数据
 * @param data 扁平数组
 * @returns 树形结构数据
 */
export function translateDataToTree(data: any[]): any[] {
  const parent = data.filter((value) => value.parentId === 'undefined' || value.parentId == null)
  const children = data.filter((value) => value.parentId !== 'undefined' && value.parentId != null)
  const translator = (parent: any[], children: any[]) => {
    parent.forEach((parent) => {
      children.forEach((current, index) => {
        if (current.parentId === parent.id) {
          const temp = JSON.parse(JSON.stringify(children))
          temp.splice(index, 1)
          translator([current], temp)
          typeof parent.children !== 'undefined' ? parent.children.push(current) : (parent.children = [current])
        }
      })
    })
  }
  translator(parent, children)
  return parent
}

/**
 * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
 * @description 树形结构数据转换成父子关系的数组
 * @param data 树形结构数据
 * @returns 扁平数组
 */
export function translateTreeToData(data: any[]): any[] {
  const result: any[] = []
  data.forEach((item) => {
    const loop = (data: any) => {
      result.push({
        id: data.id,
        name: data.name,
        parentId: data.parentId,
      })
      const child = data.children
      if (child) {
        for (let i = 0; i < child.length; i++) {
          loop(child[i])
        }
      }
    }
    loop(item)
  })
  return result
}

/**
 * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
 * @description 10位时间戳转换
 * @param time 10 位时间戳（秒）
 * @returns 中文时间字符串
 */
export function tenBitTimestamp(time: number): string {
  const date = new Date(time * 1000)
  const y = date.getFullYear()
  let m = date.getMonth() + 1
  m = m < 10 ? `${m}` : m
  let d = date.getDate()
  d = d < 10 ? `${d}` : d
  let h = date.getHours()
  h = h < 10 ? `0${h}` : h
  let minute = date.getMinutes()
  let second = date.getSeconds()
  minute = minute < 10 ? `0${minute}` : minute
  second = second < 10 ? `0${second}` : second
  return `${y}年${m}月${d}日 ${h}:${minute}:${second}` //组合
}

/**
 * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
 * @description 13位时间戳转换
 * @param time 13 位时间戳（毫秒）
 * @returns 中文时间字符串
 */
export function thirteenBitTimestamp(time: number): string {
  const date = new Date(time / 1)
  const y = date.getFullYear()
  let m = date.getMonth() + 1
  m = m < 10 ? `${m}` : m
  let d = date.getDate()
  d = d < 10 ? `${d}` : d
  let h = date.getHours()
  h = h < 10 ? `0${h}` : h
  let minute = date.getMinutes()
  let second = date.getSeconds()
  minute = minute < 10 ? `0${minute}` : minute
  second = second < 10 ? `0${second}` : second
  return `${y}年${m}月${d}日 ${h}:${minute}:${second}` //组合
}

/**
 * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
 * @description 获取随机id
 * @param length 长度，默认 32
 * @returns 随机字符串
 */
export function uuid(length = 32): string {
  const num = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890'
  let str = ''
  for (let i = 0; i < length; i++) {
    str += num.charAt(Math.floor(Math.random() * num.length))
  }
  return str
}

/**
 * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
 * @description m到n的随机数
 * @param m 上界
 * @param n 下界
 * @returns 随机整数
 */
export function random(m: number, n: number): number {
  return Math.floor(Math.random() * (m - n) + n)
}

/**
 * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
 * @description addEventListener
 * @param element 目标元素
 * @param event 事件名
 * @param handler 处理函数
 * @param useCapture 是否捕获阶段
 */
export const on = (function () {
  return function (element: any, event: string, handler: any, useCapture = false) {
    if (element && event && handler) {
      element.addEventListener(event, handler, useCapture)
    }
  }
})()

/**
 * @author https://github.com/zxwk1998/vue-admin-better （不想保留author可删除）
 * @description removeEventListener
 * @param element 目标元素
 * @param event 事件名
 * @param handler 处理函数
 */
export const off = (function () {
  return function (element: any, event: string, handler: any) {
    if (element && event) {
      element.removeEventListener(event, handler)
    }
  }
})()
