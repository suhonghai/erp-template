import request from "@/utils/request";

/**
 * ★ ERP 模板改造点：菜单管理 / 后端驱动路由接口层
 *
 *   后端前缀是 /api/v1/*，而前端 request 的 baseURL 已经是 /api，
 *   所以这里只写 /v1/... 这一段。
 *
 *   ★ 本文件是**新增**的，不改动 src/api/system.ts 与 src/api/role.ts。
 *   ★ 这些接口**没有分页参数**（菜单是树，一次性全量下发）。
 */

/** 菜单类型：M=目录 C=菜单 F=按钮 */
export type MenuType = "M" | "C" | "F";

/** 后端菜单节点（树形结构，children 递归） */
export interface MenuItem {
  /** 菜单 ID */
  id: number | string;
  /** 上级菜单 ID，0 表示顶级 */
  parentId?: number | string;
  /** 菜单名称 */
  menuName: string;
  /** 菜单类型：M 目录 / C 菜单 / F 按钮 */
  menuType: MenuType;
  /** 路由路径，如 /system/user */
  path?: string;
  /** 组件路径（相对 src/views），如 system/user/index */
  component?: string;
  /** 图标名（remixicon 名，需在 utils/vab.ts 的 faToElIcon 映射表里） */
  icon?: string;
  /** 权限标识，如 system:user:list */
  permissionCode?: string;
  /** 显示顺序 */
  orderNum?: number;
  /** 是否显示 */
  visible?: boolean | number | string;
  /** 状态："1" 启用，"0" 停用 */
  status?: string | number | boolean;
  /** 子菜单 */
  children?: MenuItem[];
}

/** 菜单新增 / 修改请求体 */
export interface MenuPayload {
  /** 上级菜单 ID，0 表示顶级 */
  parentId?: number | string;
  /** 菜单名称 */
  menuName: string;
  /** 菜单类型 */
  menuType: MenuType;
  /** 路由路径 */
  path?: string;
  /** 组件路径 */
  component?: string;
  /** 图标 */
  icon?: string;
  /** 权限标识 */
  permissionCode?: string;
  /** 显示顺序 */
  orderNum?: number;
  /** 是否显示 */
  visible?: boolean | number | string;
  /** 状态 */
  status?: string | number;
}

/**
 * @description 菜单树（管理端全量）—— GET /api/v1/admin/menus/tree
 * @returns {Promise<any>} 菜单树数组
 */
export function getMenuTree() {
  return request({
    url: "/v1/admin/menus/tree",
    method: "get",
  });
}

/**
 * @description 新增菜单 —— POST /api/v1/admin/menus
 * @param {Object} data 菜单字段
 */
export function createMenu(data: MenuPayload) {
  return request({
    url: "/v1/admin/menus",
    method: "post",
    data,
  });
}

/**
 * @description 修改菜单 —— PUT /api/v1/admin/menus/{id}
 * @param {Number|String} id 菜单 ID
 * @param {Object} data 菜单字段
 */
export function updateMenu(id: any, data: MenuPayload) {
  return request({
    url: `/v1/admin/menus/${id}`,
    method: "put",
    data,
  });
}

/**
 * @description 删除菜单 —— DELETE /api/v1/admin/menus/{id}
 * @param {Number|String} id 菜单 ID
 */
export function deleteMenu(id: any) {
  return request({
    url: `/v1/admin/menus/${id}`,
    method: "delete",
  });
}

/**
 * @description 读取角色已分配的菜单 ID —— GET /api/v1/admin/roles/{id}/menus
 * @param {Number|String} id 角色 ID
 * @returns {Promise<any>} 菜单 ID 数组（number[]）
 */
export function getRoleMenuIds(id: any) {
  return request({
    url: `/v1/admin/roles/${id}/menus`,
    method: "get",
  });
}

/**
 * @description 全量覆盖角色的菜单分配 —— PUT /api/v1/admin/roles/{id}/menus
 * @param {Number|String} id 角色 ID
 * @param {Array<Number>} menuIds 菜单 ID 数组（全量覆盖，不是增量）
 */
export function updateRoleMenus(id: any, menuIds: (number | string)[]) {
  return request({
    url: `/v1/admin/roles/${id}/menus`,
    method: "put",
    data: { menuIds: menuIds || [] },
  });
}

/**
 * @description 当前登录用户可访问的菜单树 —— GET /api/v1/auth/menu
 *   用于「后端驱动路由」：登录后拉这份菜单树生成前端路由。
 *   返回结构与 getMenuTree 相同，但只含 M/C，不含 F（按钮）。
 *
 *   ★ 这个接口在**路由守卫**里调用（登录后立即请求），一旦后端还没上线，
 *     就会拖慢整个登录流程 —— 所以这里单独设置较短的超时并**关闭重试**
 *     （失败后由守卫回退到前端静态路由）。
 * @returns {Promise<any>} 菜单树数组
 */
export function getUserMenu() {
  return request({
    url: "/v1/auth/menu",
    method: "get",
    timeout: 5000,
    // ★ 关掉 request 拦截器的自动重试（默认重试 3 次），
    //   避免后端不可用时登录页卡住几十秒
    retry: 0,
  } as any);
}
