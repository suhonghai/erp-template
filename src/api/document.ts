import request from "@/utils/request";
import { toPageParams } from "@/api/system";

/**
 * ★ ERP 模板改造点：通用单据引擎接口层
 *
 *   后端前缀是 /api/v1/admin/*，前端 request 的 baseURL 已经是 /api，
 *   所以这里只写 /v1/admin/... 这一段。
 *
 *   两组接口：
 *   1) /v1/admin/documents        —— 单据（头 + 明细 + 台账 + 状态流转）
 *   2) /v1/admin/document-sequences —— 单据编号规则
 *
 *   单据状态（后端 SysDocumentStatus）：
 *   DRAFT 草稿 → SUBMITTED 已提交 → APPROVING 审核中 → APPROVED 已审核
 *   → EFFECTIVE 已生效 → VOIDED 已作废
 */

/* ------------------------------------------------------------------ *
 *  单据
 * ------------------------------------------------------------------ */

/** 单据分页列表 —— GET /api/v1/admin/documents */
export function getDocumentPage(params: any) {
  return request({
    url: "/v1/admin/documents",
    method: "get",
    params: toPageParams(params),
  });
}

/** 单据详情 —— GET /api/v1/admin/documents/{id} */
export function getDocument(id: any) {
  return request({
    url: `/v1/admin/documents/${id}`,
    method: "get",
  });
}

/** 单据明细行 —— GET /api/v1/admin/documents/{id}/items */
export function getDocumentItems(id: any) {
  return request({
    url: `/v1/admin/documents/${id}/items`,
    method: "get",
  });
}

/** 单据台账（状态流转记录）—— GET /api/v1/admin/documents/{id}/logs */
export function getDocumentLogs(id: any) {
  return request({
    url: `/v1/admin/documents/${id}/logs`,
    method: "get",
  });
}

/** 新增单据 —— POST /api/v1/admin/documents */
export function createDocument(data: any) {
  return request({
    url: "/v1/admin/documents",
    method: "post",
    data,
  });
}

/** 修改单据 —— PUT /api/v1/admin/documents/{id} */
export function updateDocument(id: any, data: any) {
  return request({
    url: `/v1/admin/documents/${id}`,
    method: "put",
    data,
  });
}

/** 删除单据 —— DELETE /api/v1/admin/documents/{id} */
export function deleteDocument(id: any) {
  return request({
    url: `/v1/admin/documents/${id}`,
    method: "delete",
  });
}

/**
 * 单据状态流转动作。
 * 动作与后端一一对应：submit / start-review / approve / reject / effective / void。
 * @param {*} id 单据 ID
 * @param {String} action 动作名
 * @param {String} remark 备注（驳回/作废时一般必填）
 */
export function documentAction(id: any, action: string, remark?: string) {
  return request({
    url: `/v1/admin/documents/${id}/${action}`,
    method: "post",
    data: remark ? { remark } : {},
  });
}

/* ------------------------------------------------------------------ *
 *  编号规则
 * ------------------------------------------------------------------ */

/** 编号规则分页列表 —— GET /api/v1/admin/document-sequences */
export function getDocumentSequencePage(params: any) {
  return request({
    url: "/v1/admin/document-sequences",
    method: "get",
    params: toPageParams(params),
  });
}

/** 新增编号规则 —— POST /api/v1/admin/document-sequences */
export function createDocumentSequence(data: any) {
  return request({
    url: "/v1/admin/document-sequences",
    method: "post",
    data,
  });
}

/** 修改编号规则 —— PUT /api/v1/admin/document-sequences/{id} */
export function updateDocumentSequence(id: any, data: any) {
  return request({
    url: `/v1/admin/document-sequences/${id}`,
    method: "put",
    data,
  });
}

/** 删除编号规则 —— DELETE /api/v1/admin/document-sequences/{id} */
export function deleteDocumentSequence(id: any) {
  return request({
    url: `/v1/admin/document-sequences/${id}`,
    method: "delete",
  });
}
