/**
 * ★ 公告不接外网接口：
 *   外网公告接口既不属于 ERP 业务，也依赖外网
 *   （当前线上已 429，超时/跨域时首页还会弹出无意义的报错）。
 *   这里直接返回空公告，首页不再展示公告横幅。
 */
export function getNoticeList() {
  return Promise.resolve({ code: 0, msg: "success", data: null });
}
