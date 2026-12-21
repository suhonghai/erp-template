/**
 * ★ 广告位不接外网接口：
 *   外网广告接口属于演示数据，依赖外网且线上已 429，
 *   还会在首页刷一串 CORS 报错。
 *   这里直接返回空列表，首页不再请求外部广告。
 */
export function getList() {
  return Promise.resolve({ code: 0, msg: "success", data: [] });
}
