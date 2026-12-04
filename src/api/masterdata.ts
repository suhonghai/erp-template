import request from "@/utils/request";
import { toPageParams } from "@/api/system";

/**
 * ★ ERP 模板改造点：主数据模块接口层
 *
 *   后端前缀是 /api/v1/admin/*，前端 request 的 baseURL 已经是 /api，
 *   所以这里只写 /v1/admin/... 这一段。
 *
 *   覆盖 5 个主数据资源：客户供应商 / 商品 / 仓库 / 计量单位 / 币种。
 *   每个资源都有列表（分页）、新增、修改、删除，以及一个只返回启用项的
 *   `/options` 接口（供其它页面的下拉框使用）。
 *
 *   状态取值统一为 "1" = 启用 / "0" = 停用。
 */

/* ------------------------------------------------------------------ *
 *  客户 / 供应商
 * ------------------------------------------------------------------ */

/** 客户供应商分页列表 —— GET /api/v1/admin/md/partners */
export function getPartnerPage(params: any) {
  return request({
    url: "/v1/admin/md/partners",
    method: "get",
    params: toPageParams(params),
  });
}

/** 客户供应商下拉选项 —— GET /api/v1/admin/md/partners/options */
export function getPartnerOptions(params: any = {}) {
  return request({
    url: "/v1/admin/md/partners/options",
    method: "get",
    params,
  });
}

/** 新增客户供应商 —— POST /api/v1/admin/md/partners */
export function createPartner(data: any) {
  return request({
    url: "/v1/admin/md/partners",
    method: "post",
    data,
  });
}

/** 修改客户供应商 —— PUT /api/v1/admin/md/partners/{id} */
export function updatePartner(id: any, data: any) {
  return request({
    url: `/v1/admin/md/partners/${id}`,
    method: "put",
    data,
  });
}

/** 删除客户供应商 —— DELETE /api/v1/admin/md/partners/{id} */
export function deletePartner(id: any) {
  return request({
    url: `/v1/admin/md/partners/${id}`,
    method: "delete",
  });
}

/* ------------------------------------------------------------------ *
 *  商品
 * ------------------------------------------------------------------ */

/** 商品分页列表 —— GET /api/v1/admin/md/items */
export function getItemPage(params: any) {
  return request({
    url: "/v1/admin/md/items",
    method: "get",
    params: toPageParams(params),
  });
}

/** 商品下拉选项 —— GET /api/v1/admin/md/items/options */
export function getItemOptions(params: any = {}) {
  return request({
    url: "/v1/admin/md/items/options",
    method: "get",
    params,
  });
}

/** 新增商品 —— POST /api/v1/admin/md/items */
export function createItem(data: any) {
  return request({
    url: "/v1/admin/md/items",
    method: "post",
    data,
  });
}

/** 修改商品 —— PUT /api/v1/admin/md/items/{id} */
export function updateItem(id: any, data: any) {
  return request({
    url: `/v1/admin/md/items/${id}`,
    method: "put",
    data,
  });
}

/** 删除商品 —— DELETE /api/v1/admin/md/items/{id} */
export function deleteItem(id: any) {
  return request({
    url: `/v1/admin/md/items/${id}`,
    method: "delete",
  });
}

/* ------------------------------------------------------------------ *
 *  仓库
 * ------------------------------------------------------------------ */

/** 仓库分页列表 —— GET /api/v1/admin/md/warehouses */
export function getWarehousePage(params: any) {
  return request({
    url: "/v1/admin/md/warehouses",
    method: "get",
    params: toPageParams(params),
  });
}

/** 仓库下拉选项 —— GET /api/v1/admin/md/warehouses/options */
export function getWarehouseOptions(params: any = {}) {
  return request({
    url: "/v1/admin/md/warehouses/options",
    method: "get",
    params,
  });
}

/** 新增仓库 —— POST /api/v1/admin/md/warehouses */
export function createWarehouse(data: any) {
  return request({
    url: "/v1/admin/md/warehouses",
    method: "post",
    data,
  });
}

/** 修改仓库 —— PUT /api/v1/admin/md/warehouses/{id} */
export function updateWarehouse(id: any, data: any) {
  return request({
    url: `/v1/admin/md/warehouses/${id}`,
    method: "put",
    data,
  });
}

/** 删除仓库 —— DELETE /api/v1/admin/md/warehouses/{id} */
export function deleteWarehouse(id: any) {
  return request({
    url: `/v1/admin/md/warehouses/${id}`,
    method: "delete",
  });
}

/* ------------------------------------------------------------------ *
 *  计量单位
 * ------------------------------------------------------------------ */

/** 计量单位分页列表 —— GET /api/v1/admin/md/units */
export function getUnitPage(params: any) {
  return request({
    url: "/v1/admin/md/units",
    method: "get",
    params: toPageParams(params),
  });
}

/** 计量单位下拉选项 —— GET /api/v1/admin/md/units/options */
export function getUnitOptions(params: any = {}) {
  return request({
    url: "/v1/admin/md/units/options",
    method: "get",
    params,
  });
}

/** 新增计量单位 —— POST /api/v1/admin/md/units */
export function createUnit(data: any) {
  return request({
    url: "/v1/admin/md/units",
    method: "post",
    data,
  });
}

/** 修改计量单位 —— PUT /api/v1/admin/md/units/{id} */
export function updateUnit(id: any, data: any) {
  return request({
    url: `/v1/admin/md/units/${id}`,
    method: "put",
    data,
  });
}

/** 删除计量单位 —— DELETE /api/v1/admin/md/units/{id} */
export function deleteUnit(id: any) {
  return request({
    url: `/v1/admin/md/units/${id}`,
    method: "delete",
  });
}

/* ------------------------------------------------------------------ *
 *  币种
 * ------------------------------------------------------------------ */

/** 币种分页列表 —— GET /api/v1/admin/md/currencies */
export function getCurrencyPage(params: any) {
  return request({
    url: "/v1/admin/md/currencies",
    method: "get",
    params: toPageParams(params),
  });
}

/** 币种下拉选项 —— GET /api/v1/admin/md/currencies/options */
export function getCurrencyOptions(params: any = {}) {
  return request({
    url: "/v1/admin/md/currencies/options",
    method: "get",
    params,
  });
}

/** 新增币种 —— POST /api/v1/admin/md/currencies */
export function createCurrency(data: any) {
  return request({
    url: "/v1/admin/md/currencies",
    method: "post",
    data,
  });
}

/** 修改币种 —— PUT /api/v1/admin/md/currencies/{id} */
export function updateCurrency(id: any, data: any) {
  return request({
    url: `/v1/admin/md/currencies/${id}`,
    method: "put",
    data,
  });
}

/** 删除币种 —— DELETE /api/v1/admin/md/currencies/{id} */
export function deleteCurrency(id: any) {
  return request({
    url: `/v1/admin/md/currencies/${id}`,
    method: "delete",
  });
}
