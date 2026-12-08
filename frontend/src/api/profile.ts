import request from "@/utils/request";

/**
 * ★ ERP 模板改造点：个人中心接口层
 *
 *   本文件是**新增**的，不改动 src/api/user.ts。
 *   当前用户信息（/v1/auth/me）由 src/api/user.ts 提供，
 *   这里只补「修改密码」这个没有现成封装的接口。
 */

/** 修改密码请求体（字段名与后端 ChangePasswordRequest 保持一致） */
export interface ChangePasswordPayload {
  /** 当前密码 */
  currentPassword: string;
  /** 新密码 */
  newPassword: string;
}

/**
 * @description 修改密码 —— POST /api/v1/auth/local/change-password
 * @param {Object} data { currentPassword, newPassword }
 */
export function changePassword(data: ChangePasswordPayload) {
  return request({
    url: "/v1/auth/local/change-password",
    method: "post",
    data,
  });
}
