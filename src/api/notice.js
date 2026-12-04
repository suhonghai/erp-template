/**
 * ★ ERP 模板改造点：
 *   上游这里请求 vuejs-core.cn 的公告接口，既不属于 ERP 业务，也依赖外网
 *   （当前线上已 429，超时/跨域时首页还会弹出无意义的报错）。
 *   本模板改为返回空公告，首页不再展示上游公告横幅。
 */
export function getNoticeList() {
  return Promise.resolve({ code: 0, msg: "success", data: null });
}
