import request from "@/utils/request";
import { toPageParams } from "@/api/system";

/**
 * ★ ERP 模板改造点：审批流接口层
 *
 *   后端前缀是 /api/v1/admin/*，前端 request 的 baseURL 已经是 /api，
 *   所以这里只写 /v1/admin/... 这一段。
 *
 *   三组接口：
 *   1) /v1/admin/approval-templates —— 流程模板（含节点链）
 *   2) /v1/admin/approval-instances —— 审批实例（含审批记录）
 *   3) /v1/admin/approval-tasks     —— 我的待办
 *
 *   审批状态（后端 ApprovalStatus）：
 *   PENDING 待审批 / APPROVED 已通过 / REJECTED 已驳回 / CANCELLED 已撤销
 */

/* ------------------------------------------------------------------ *
 *  流程模板
 * ------------------------------------------------------------------ */

/** 流程模板分页列表 —— GET /api/v1/admin/approval-templates */
export function getApprovalTemplatePage(params: any) {
  return request({
    url: "/v1/admin/approval-templates",
    method: "get",
    params: toPageParams(params),
  });
}

/** 流程模板详情 —— GET /api/v1/admin/approval-templates/{id} */
export function getApprovalTemplate(id: any) {
  return request({
    url: `/v1/admin/approval-templates/${id}`,
    method: "get",
  });
}

/** 流程模板节点链 —— GET /api/v1/admin/approval-templates/{id}/nodes */
export function getApprovalTemplateNodes(id: any) {
  return request({
    url: `/v1/admin/approval-templates/${id}/nodes`,
    method: "get",
  });
}

/** 新增流程模板 —— POST /api/v1/admin/approval-templates */
export function createApprovalTemplate(data: any) {
  return request({
    url: "/v1/admin/approval-templates",
    method: "post",
    data,
  });
}

/** 修改流程模板（含节点链整体覆盖）—— PUT /api/v1/admin/approval-templates/{id} */
export function updateApprovalTemplate(id: any, data: any) {
  return request({
    url: `/v1/admin/approval-templates/${id}`,
    method: "put",
    data,
  });
}

/** 删除流程模板 —— DELETE /api/v1/admin/approval-templates/{id} */
export function deleteApprovalTemplate(id: any) {
  return request({
    url: `/v1/admin/approval-templates/${id}`,
    method: "delete",
  });
}

/* ------------------------------------------------------------------ *
 *  审批实例
 * ------------------------------------------------------------------ */

/** 审批实例分页列表 —— GET /api/v1/admin/approval-instances */
export function getApprovalInstancePage(params: any) {
  return request({
    url: "/v1/admin/approval-instances",
    method: "get",
    params: toPageParams(params),
  });
}

/** 审批实例详情 —— GET /api/v1/admin/approval-instances/{id} */
export function getApprovalInstance(id: any) {
  return request({
    url: `/v1/admin/approval-instances/${id}`,
    method: "get",
  });
}

/** 审批记录 —— GET /api/v1/admin/approval-instances/{id}/records */
export function getApprovalInstanceRecords(id: any) {
  return request({
    url: `/v1/admin/approval-instances/${id}/records`,
    method: "get",
  });
}

/** 发起审批 —— POST /api/v1/admin/approval-instances */
export function createApprovalInstance(data: any) {
  return request({
    url: "/v1/admin/approval-instances",
    method: "post",
    data,
  });
}

/**
 * 审批动作（通过 / 驳回 / 撤销）。
 * @param {*} id 实例 ID
 * @param {String} action approve | reject | cancel
 * @param {String} comment 审批意见
 */
export function approvalInstanceAction(
  id: any,
  action: string,
  comment?: string
) {
  return request({
    url: `/v1/admin/approval-instances/${id}/${action}`,
    method: "post",
    data: comment ? { comment } : {},
  });
}

/* ------------------------------------------------------------------ *
 *  我的待办
 * ------------------------------------------------------------------ */

/** 我的待办分页列表 —— GET /api/v1/admin/approval-tasks */
export function getApprovalTaskPage(params: any) {
  return request({
    url: "/v1/admin/approval-tasks",
    method: "get",
    params: toPageParams(params),
  });
}
