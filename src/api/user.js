import request from "@/utils/request";

/**
 * ★ ERP 模板改造点：
 *   后端是 skillhub-me（Spring Security + Spring Session），接口前缀 /api/v1/auth/*，
 *   登录响应里**没有 token**，而是下发 SESSION cookie 做鉴权。
 *   前端 baseURL 已经是 /api，所以这里只写 /v1/... 这一段。
 */

/** 本地账号登录 —— POST /api/v1/auth/local/login */
export async function login(data) {
  return request({
    url: "/v1/auth/local/login",
    method: "post",
    data,
  });
}

/** 当前登录用户信息 —— GET /api/v1/auth/me */
export function getUserInfo() {
  return request({
    url: "/v1/auth/me",
    method: "get",
  });
}

/** 登出 —— POST /api/v1/auth/logout（Spring Security 的 logoutUrl） */
export function logout() {
  return request({
    url: "/v1/auth/logout",
    method: "post",
  });
}

/** 本地账号注册 —— POST /api/v1/auth/local/register */
export function register(data) {
  return request({
    url: "/v1/auth/local/register",
    method: "post",
    data,
  });
}
