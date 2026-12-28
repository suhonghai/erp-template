import request, { ensureCsrfCookie } from "@/utils/request";
import type { ApiResponse } from "@/types/api";

/**
 * ★ 接口前缀说明：
 *   后端是 ERP 模板后端（Spring Security + Spring Session），接口前缀 /api/v1/auth/*，
 *   登录响应里**没有 token**，而是下发 SESSION cookie 做鉴权。
 *   前端 baseURL 已经是 /api，所以这里只写 /v1/... 这一段。
 */

/** 本地账号登录 —— POST /api/v1/auth/local/login */
export async function login(data: Record<string, any>): Promise<ApiResponse<any>> {
  await ensureCsrfCookie();
  return request({
    url: "/v1/auth/local/login",
    method: "post",
    data,
  });
}

/** 当前登录用户信息 —— GET /api/v1/auth/me */
export function getUserInfo(): Promise<ApiResponse<any>> {
  return request({
    url: "/v1/auth/me",
    method: "get",
  });
}

/**
 * 图形验证码 —— GET /api/v1/auth/captcha
 * 返回 captchaId（提交登录时带回）+ image（base64 图片）
 */
export function getCaptcha(): Promise<ApiResponse<any>> {
  return request({
    url: "/v1/auth/captcha",
    method: "get",
  });
}

/** 登出 —— POST /api/v1/auth/logout（Spring Security 的 logoutUrl） */
export async function logout(): Promise<ApiResponse<any>> {
  await ensureCsrfCookie();
  return request({
    url: "/v1/auth/logout",
    method: "post",
  });
}

/** 本地账号注册 —— POST /api/v1/auth/local/register */
export async function register(data: Record<string, any>): Promise<ApiResponse<any>> {
  await ensureCsrfCookie();
  return request({
    url: "/v1/auth/local/register",
    method: "post",
    data,
  });
}
