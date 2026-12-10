/**
 * @description 默认网络配置
 *
 * ★ ERP 模板改造点：
 *   早期版本默认走 `/erp-mock-server`（本地 mock 数据）。
 *   本模板**不使用 mock** —— 前后端连真后端，开发期由 Vite dev server
 *   把 `/api` 代理到后端（见 vite.config.ts 的 server.proxy）。
 *   生产环境由 nginx 把 `/api` 反代到后端（见 deploy/nginx.conf.template）。
 *
 * ★ Vite 迁移改造点：由 CommonJS 改为 ESM（默认导出 + 具名导出）。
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
  successCode: [200, 0] as number[],
  // 登录失效 code（后端未认证统一返回 401，Session 过期时触发）
  invalidCode: 401,
  // 无权限 code（后端权限不足统一返回 403）
  noPermissionCode: 403,
};

export const {
  baseURL,
  contentType,
  messageDuration,
  requestTimeout,
  successCode,
  invalidCode,
  noPermissionCode,
} = network;

export default network;
