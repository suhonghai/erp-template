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
  const query = {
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

/* ------------------------------------------------------------------ *
 *  字典类型
 * ------------------------------------------------------------------ */

/** 字典类型分页列表 —— GET /api/v1/admin/dicts */
export function getDictPage(params: any) {
  return request({
    url: "/v1/admin/dicts",
    method: "get",
    params: toPageParams(params),
  });
}

/** 新增字典类型 —— POST /api/v1/admin/dicts */
export function createDict(data: any) {
  return request({
    url: "/v1/admin/dicts",
    method: "post",
    data,
  });
}

/** 修改字典类型 —— PUT /api/v1/admin/dicts/{id} */
export function updateDict(id: any, data: any) {
  return request({
    url: `/v1/admin/dicts/${id}`,
    method: "put",
    data,
  });
}

/** 删除字典类型 —— DELETE /api/v1/admin/dicts/{id} */
export function deleteDict(id: any) {
  return request({
    url: `/v1/admin/dicts/${id}`,
    method: "delete",
  });
}

/* ------------------------------------------------------------------ *
 *  字典项
 * ------------------------------------------------------------------ */

/**
 * @description 按字典类型取字典项（不分页，供下拉框使用）
 *   —— GET /api/v1/admin/dict-items/by-type/{dictType}
 * @param {String} dictType 字典类型
 */
export function getDictItemsByType(dictType: any) {
  return request({
    url: `/v1/admin/dict-items/by-type/${dictType}`,
    method: "get",
  });
}

/** 字典项分页列表 —— GET /api/v1/admin/dict-items */
export function getDictItemPage(params: any) {
  return request({
    url: "/v1/admin/dict-items",
    method: "get",
    params: toPageParams(params),
  });
}

/** 新增字典项 —— POST /api/v1/admin/dict-items */
export function createDictItem(data: any) {
  return request({
    url: "/v1/admin/dict-items",
    method: "post",
    data,
  });
}

/** 修改字典项 —— PUT /api/v1/admin/dict-items/{id} */
export function updateDictItem(id: any, data: any) {
  return request({
    url: `/v1/admin/dict-items/${id}`,
    method: "put",
    data,
  });
}

/** 删除字典项 —— DELETE /api/v1/admin/dict-items/{id} */
export function deleteDictItem(id: any) {
  return request({
    url: `/v1/admin/dict-items/${id}`,
    method: "delete",
  });
}

/* ------------------------------------------------------------------ *
 *  参数配置
 * ------------------------------------------------------------------ */

/** 参数配置分页列表 —— GET /api/v1/admin/configs */
export function getConfigPage(params: any) {
  return request({
    url: "/v1/admin/configs",
    method: "get",
    params: toPageParams(params),
  });
}

/** 新增参数配置 —— POST /api/v1/admin/configs */
export function createConfig(data: any) {
  return request({
    url: "/v1/admin/configs",
    method: "post",
    data,
  });
}

/** 修改参数配置 —— PUT /api/v1/admin/configs/{id} */
export function updateConfig(id: any, data: any) {
  return request({
    url: `/v1/admin/configs/${id}`,
    method: "put",
    data,
  });
}

/** 删除参数配置 —— DELETE /api/v1/admin/configs/{id} */
export function deleteConfig(id: any) {
  return request({
    url: `/v1/admin/configs/${id}`,
    method: "delete",
  });
}

/* ------------------------------------------------------------------ *
 *  公告管理
 * ------------------------------------------------------------------ */

/** 公告分页列表 —— GET /api/v1/admin/notices */
export function getNoticePage(params: any) {
  return request({
    url: "/v1/admin/notices",
    method: "get",
    params: toPageParams(params),
  });
}

/** 新增公告 —— POST /api/v1/admin/notices */
export function createNotice(data: any) {
  return request({
    url: "/v1/admin/notices",
    method: "post",
    data,
  });
}

/** 修改公告 —— PUT /api/v1/admin/notices/{id} */
export function updateNotice(id: any, data: any) {
  return request({
    url: `/v1/admin/notices/${id}`,
    method: "put",
    data,
  });
}

/** 删除公告 —— DELETE /api/v1/admin/notices/{id} */
export function deleteNotice(id: any) {
  return request({
    url: `/v1/admin/notices/${id}`,
    method: "delete",
  });
}

/* ------------------------------------------------------------------ *
 *  部门管理
 * ------------------------------------------------------------------ */

/** 部门树 —— GET /api/v1/admin/depts/tree */
export function getDeptTree() {
  return request({
    url: "/v1/admin/depts/tree",
    method: "get",
  });
}

/** 新增部门 —— POST /api/v1/admin/depts */
export function createDept(data: any) {
  return request({
    url: "/v1/admin/depts",
    method: "post",
    data,
  });
}

/** 修改部门 —— PUT /api/v1/admin/depts/{id} */
export function updateDept(id: any, data: any) {
  return request({
    url: `/v1/admin/depts/${id}`,
    method: "put",
    data,
  });
}

/** 删除部门 —— DELETE /api/v1/admin/depts/{id} */
export function deleteDept(id: any) {
  return request({
    url: `/v1/admin/depts/${id}`,
    method: "delete",
  });
}

/* ------------------------------------------------------------------ *
 *  岗位管理
 * ------------------------------------------------------------------ */

/** 岗位分页列表 —— GET /api/v1/admin/posts */
export function getPostPage(params: any) {
  return request({
    url: "/v1/admin/posts",
    method: "get",
    params: toPageParams(params),
  });
}

/** 新增岗位 —— POST /api/v1/admin/posts */
export function createPost(data: any) {
  return request({
    url: "/v1/admin/posts",
    method: "post",
    data,
  });
}

/** 修改岗位 —— PUT /api/v1/admin/posts/{id} */
export function updatePost(id: any, data: any) {
  return request({
    url: `/v1/admin/posts/${id}`,
    method: "put",
    data,
  });
}

/** 删除岗位 —— DELETE /api/v1/admin/posts/{id} */
export function deletePost(id: any) {
  return request({
    url: `/v1/admin/posts/${id}`,
    method: "delete",
  });
}

export { num, toPageParams };
