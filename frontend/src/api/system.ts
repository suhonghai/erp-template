import request from "@/utils/request";

/**
 * ★ ERP 模板改造点：系统管理模块接口层
 *
 *   后端前缀是 /api/v1/admin/*，而前端 request 的 baseURL 已经是 /api，
 *   所以这里只写 /v1/admin/... 这一段。
 *
 *   鉴权：后端是 Spring Session + Cookie，没有 token。
 *   request 拦截器已经处理了 withCredentials，这里**不要**再自己加 token 逻辑。
 *
 *   分页：后端统一用 Spring Data 的 PageRequest.of(page, size)，页码从 **0** 开始
 *   （见 AdminUserAppService#listUsers）。而前端 el-pagination 从 **1** 开始，
 *   两者的换算集中放在 toPageParams 里，后端哪天改成 1-based 只改一个常量即可。
 */

/** 前端页码(1-based) 与后端页码(0-based) 的偏移量 */
const PAGE_OFFSET = 1;

/**
 * @description 组装分页查询参数，并过滤掉空字符串/null 的查询条件
 * @param {Object} params 前端页面参数 { search, status, page, size, ... }
 * @returns {Object} 后端 query 参数
 */
function toPageParams(params: any = {}): any {
  const { page, size, ...rest } = params || {};
  const query: Record<string, any> = {
    page: Math.max(0, (Number(page) || 1) - PAGE_OFFSET),
    size: Number(size) || 10,
  };
  Object.keys(rest).forEach((key) => {
    const value = rest[key];
    if (value !== undefined && value !== null && value !== "") {
      query[key] = value;
    }
  });
  return query;
}

/**
 * @description 数字型入参统一转字符串
 *   request 拦截器里有 `pickBy(config.data, identity)`，会把值为 0/false/"" 的
 *   字段**直接剔除**（比如 orderNum=0、status="0"、parentId=0）。
 *   转成字符串后既能过掉 pickBy，Jackson 也能把 "0" 反序列化成 Integer/Long。
 * @param {*} value 原始值
 * @returns {String|undefined} 字符串形式的值，空值返回 undefined
 */
function num(value: any): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  return String(value);
}

/* ------------------------------------------------------------------ *
 *  用户管理
 * ------------------------------------------------------------------ */

/**
 * @description 用户分页列表 —— GET /api/v1/admin/users
 * @param {Object} params { search, status, page, size }
 */
export function getUserPage(params: any) {
  return request({
    url: "/v1/admin/users",
    method: "get",
    params: toPageParams(params),
  });
}

/**
 * @description 修改用户角色 —— PUT /api/v1/admin/users/{userId}/role
 * @param {String} userId 用户 ID
 * @param {String} role 角色编码，如 SUPER_ADMIN / USER_ADMIN / AUDITOR / USER
 */
export function updateUserRole(userId: any, role: any) {
  return request({
    url: `/v1/admin/users/${userId}/role`,
    method: "put",
    data: { role },
  });
}

/**
 * @description 修改用户状态 —— PUT /api/v1/admin/users/{userId}/status
 * @param {String} userId 用户 ID
 * @param {String} status 状态，如 ACTIVE / DISABLED
 */
export function updateUserStatus(userId: any, status: any) {
  return request({
    url: `/v1/admin/users/${userId}/status`,
    method: "put",
    data: { status },
  });
}

export { num, toPageParams };
