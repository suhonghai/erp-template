import request from "@/utils/request";
import { num, toPageParams } from "@/api/system";

/**
 * ★ ERP 模板改造点：角色管理 / 权限分配接口层
 *
 *   后端前缀是 /api/v1/admin/*，而前端 request 的 baseURL 已经是 /api，
 *   所以这里只写 /v1/admin/... 这一段。
 *
 *   分页：与 system.ts 保持一致 —— 前端页码从 1 开始，后端从 0 开始，
 *   换算逻辑复用 toPageParams（后端哪天改成 1-based 只改一个常量即可）。
 *
 *   ★ 本文件是**新增**的，不改动 src/api/system.ts。
 */

/** 角色行数据 */
export interface RoleItem {
  /** 角色 ID */
  id: number | string;
  /** 角色编码，如 SUPER_ADMIN */
  roleCode: string;
  /** 角色名称 */
  roleName: string;
  /** 描述 */
  description?: string;
  /** 状态："1" = 启用，"0" = 停用 */
  status: string;
  /** 已分配用户数 */
  userCount?: number;
  /** 创建时间 */
  createdAt?: string;
}

/** 角色新增 / 修改请求体 */
export interface RolePayload {
  roleCode: string;
  roleName: string;
  description?: string;
  status: string;
}

/** 可分配权限项 */
export interface PermissionItem {
  /** 权限码，如 user:list */
  code: string;
  /** 权限名称 */
  name: string;
  /** 权限分组 */
  group?: string;
}

/**
 * @description 角色分页列表 —— GET /api/v1/admin/roles
 * @param {Object} params { search, status, page, size }
 */
export function getRolePage(params: any = {}) {
  return request({
    url: "/v1/admin/roles",
    method: "get",
    params: toPageParams(params),
  });
}

/**
 * @description 新增角色 —— POST /api/v1/admin/roles
 * @param {Object} data { roleCode, roleName, description, status }
 */
export function createRole(data: RolePayload) {
  return request({
    url: "/v1/admin/roles",
    method: "post",
    data,
  });
}

/**
 * @description 修改角色 —— PUT /api/v1/admin/roles/{id}
 * @param {Number|String} id 角色 ID
 * @param {Object} data { roleCode, roleName, description, status }
 */
export function updateRole(id: any, data: RolePayload) {
  return request({
    url: `/v1/admin/roles/${id}`,
    method: "put",
    data,
  });
}

/**
 * @description 删除角色 —— DELETE /api/v1/admin/roles/{id}
 * @param {Number|String} id 角色 ID
 */
export function deleteRole(id: any) {
  return request({
    url: `/v1/admin/roles/${id}`,
    method: "delete",
  });
}

/**
 * @description 读取角色已分配的权限码 —— GET /api/v1/admin/roles/{id}/permissions
 * @param {Number|String} id 角色 ID
 * @returns {Promise<any>} 权限码数组（字符串）
 */
export function getRolePermissions(id: any) {
  return request({
    url: `/v1/admin/roles/${id}/permissions`,
    method: "get",
  });
}

/**
 * @description 全量覆盖角色权限 —— PUT /api/v1/admin/roles/{id}/permissions
 * @param {Number|String} id 角色 ID
 * @param {Array<String>} permissions 权限码数组（全量覆盖，不是增量）
 */
export function updateRolePermissions(id: any, permissions: string[]) {
  return request({
    url: `/v1/admin/roles/${id}/permissions`,
    method: "put",
    data: { permissions: permissions || [] },
  });
}

/**
 * @description 权限清单 —— GET /api/v1/admin/permissions
 * @param {Object} params { search }
 * @returns {Promise<any>} 权限项数组 [{ code, name, group }]
 */
export function getPermissionList(params: any = {}) {
  return request({
    url: "/v1/admin/permissions",
    method: "get",
    params: toPageParams(params),
  });
}

export { num };
