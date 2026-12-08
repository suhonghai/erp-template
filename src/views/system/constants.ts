/**
 * ★ 系统管理模块公用常量
 *   status 取值约定为：
 *     "1" = 启用，"0" = 停用
 *   如果后端改成 ACTIVE/DISABLED 或别的约定，只需要改这一个文件。
 */

import type { CrudColumnOption, SearchFieldOption } from "@/components/erp/types";

/** 启用/停用状态选项 */
export const STATUS_OPTIONS: CrudColumnOption[] = [
  { label: "启用", value: "1", type: "success" },
  { label: "停用", value: "0", type: "info" },
];

/** 用户状态（后端 UserStatus 枚举） */
export const USER_STATUS_OPTIONS: CrudColumnOption[] = [
  { label: "正常", value: "ACTIVE", type: "success" },
  { label: "待审核", value: "PENDING", type: "warning" },
  { label: "已禁用", value: "DISABLED", type: "info" },
  { label: "已合并", value: "MERGED", type: "info" },
];

/** 可分配的平台角色（与后端 role 表里的 code 对应） */
export const USER_ROLE_OPTIONS: SearchFieldOption[] = [
  { label: "超级管理员", value: "SUPER_ADMIN" },
  { label: "用户管理员", value: "USER_ADMIN" },
  { label: "审计员", value: "AUDITOR" },
  { label: "普通用户", value: "USER" },
];

/** 表格日期时间展示格式 */
export const DATE_TIME_FORMAT = "YYYY-MM-DD HH:mm:ss";
