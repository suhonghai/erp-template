/**
 * ★ ERP 模板改造点：
 *   上游这里请求 vuejs-core.cn 的广告接口，属于上游演示数据，
 *   依赖外网且线上已 429，还会在首页刷一串 CORS 报错。
 *   本模板改为返回空列表，首页不再请求外部广告。
 */
export function getList() {
  return Promise.resolve({ code: 0, msg: "success", data: [] });
}
