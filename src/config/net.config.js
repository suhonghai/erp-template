/**
 * @description 默认网络配置
 *
 * ★ ERP 模板改造点：
 *   上游项目默认走 `/vab-mock-server`（本地 mock 数据）。
 *   本模板**不使用 mock** —— 前后端连真后端，开发期由 rspack dev-server
 *   把 `/api` 代理到后端（见 rspack.config.js 的 devServer.proxy）。
 *   生产环境由 nginx 把 `/api` 反代到后端（见 deploy/nginx.conf.template）。
 **/
const network = {
  // 接口地址：开发期走 dev-server proxy，生产期走 nginx 反代，两边都是同源 /api
  baseURL: "/api",
  // 配后端数据的接收方式 application/json;charset=UTF-8 或者 application/x-www-form-urlencoded;charset=UTF-8
  contentType: "application/json;charset=UTF-8",
  // 消息框消失时间
  messageDuration: 3000,
  // 最长请求时间
  requestTimeout: 15000,
  // 操作正常 code，支持 String、Array、int 多种类型
  successCode: [200, 0],
  // 登录失效 code
  invalidCode: 402,
  // 无权限 code
  noPermissionCode: 401,
};
module.exports = network;
