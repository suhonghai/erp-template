/**
 * ★ 审批流模块公用常量
 *
 *   审批状态与后端 ApprovalStatus 枚举严格一致：
 *   PENDING 待审批 / APPROVED 已通过 / REJECTED 已驳回 / CANCELLED 已撤销
 *
 *   节点类型与后端 ApprovalNodeType 枚举严格一致：
 *   APPROVAL 审批 / COPY 抄送
 */

/** 审批状态选项（tag 着色 + 查询下拉） */
export const APPROVAL_STATUS_OPTIONS = [
  { label: "待审批", value: "PENDING", type: "warning" },
  { label: "已通过", value: "APPROVED", type: "success" },
  { label: "已驳回", value: "REJECTED", type: "danger" },
  { label: "已撤销", value: "CANCELLED", type: "info" },
];

/** 审批节点类型 */
export const NODE_TYPE_OPTIONS = [
  { label: "审批", value: "APPROVAL" },
  { label: "抄送", value: "COPY" },
];

/** 审批动作中文名（台账展示用） */
export const APPROVAL_ACTION_TEXT: Record<string, string> = {
  SUBMIT: "提交",
  APPROVE: "通过",
  REJECT: "驳回",
  CANCEL: "撤销",
  COPY: "抄送",
};
