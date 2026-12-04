/**
 * ★ 通用单据模块公用常量
 *
 *   单据状态与后端 SysDocumentStatus 枚举严格一致：
 *   DRAFT 草稿 → SUBMITTED 已提交 → APPROVING 审核中 → APPROVED 已审核
 *   → EFFECTIVE 已生效 → VOIDED 已作废
 *
 *   编号规则的重置周期与后端 SysSequenceResetCycle 一致：
 *   DAY / MONTH / YEAR / NEVER
 */

/** 单据状态选项（列表 tag 着色 + 查询下拉） */
export const DOC_STATUS_OPTIONS = [
  { label: "草稿", value: "DRAFT", type: "info" },
  { label: "已提交", value: "SUBMITTED", type: "warning" },
  { label: "审核中", value: "APPROVING", type: "warning" },
  { label: "已审核", value: "APPROVED", type: "success" },
  { label: "已生效", value: "EFFECTIVE", type: "success" },
  { label: "已作废", value: "VOIDED", type: "danger" },
];

/** 编号规则 —— 重置周期 */
export const RESET_CYCLE_OPTIONS = [
  { label: "按日", value: "DAY" },
  { label: "按月", value: "MONTH" },
  { label: "按年", value: "YEAR" },
  { label: "永不重置", value: "NEVER" },
];

/** 编号规则 —— 日期格式 */
export const DATE_FORMAT_OPTIONS = [
  { label: "yyyyMMdd（年月日）", value: "yyyyMMdd" },
  { label: "yyyyMM（年月）", value: "yyyyMM" },
  { label: "不带日期", value: "" },
];

/** 金额格式化：保留 2 位小数 */
export function formatAmount(value: any): string {
  if (value === undefined || value === null || value === "") return "";
  const num = Number(value);
  if (Number.isNaN(num)) return String(value);
  return num.toFixed(2);
}

/** 行金额预览：qty × price × discount，2 位四舍五入（与后端规则一致） */
export function calcLineAmount(
  qty: any,
  price: any,
  discount: any
): number {
  const q = Number(qty) || 0;
  const p = Number(price) || 0;
  const d = discount === undefined || discount === null || discount === ""
    ? 1
    : Number(discount);
  const factor = Number.isNaN(d) ? 1 : d;
  return Math.round(q * p * factor * 100) / 100;
}
